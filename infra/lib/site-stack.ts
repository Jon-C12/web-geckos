import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as targets from 'aws-cdk-lib/aws-route53-targets';
import * as wafv2 from 'aws-cdk-lib/aws-wafv2';
import type { Construct } from 'constructs';

export interface SiteStackProps extends StackProps {
  domain: string;
  alertEmail: string;
  monthlyBudgetUsd: number;
  githubSubject: string;
}

const GITHUB_ISSUER = 'token.actions.githubusercontent.com';

// Everything on the distribution must stay within CloudFront's Free plan:
// AWS-managed cache and header policies only, at most 5 firewall rules, and a
// firewall attached at all times.
export class SiteStack extends Stack {
  constructor(scope: Construct, id: string, props: SiteStackProps) {
    super(scope, id, props);

    const bucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const zone = props.domain
      ? route53.HostedZone.fromLookup(this, 'Zone', { domainName: props.domain })
      : undefined;
    const domainNames = zone ? [props.domain, `www.${props.domain}`] : undefined;

    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      comment: 'The Geckos website',
      defaultRootObject: 'index.html',
      domainNames,
      certificate: zone
        ? new acm.Certificate(this, 'Certificate', {
            domainName: props.domain,
            subjectAlternativeNames: [`www.${props.domain}`],
            validation: acm.CertificateValidation.fromDns(zone),
          })
        : undefined,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      webAclId: this.firewall().attrArn,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        compress: true,
        functionAssociations: zone
          ? [
              {
                eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
                function: this.wwwRedirect(props.domain),
              },
            ]
          : undefined,
      },
      // A private bucket answers 403 for files that don't exist.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 404,
        responsePagePath: '/404.html',
        ttl: Duration.minutes(1),
      })),
    });

    if (zone) {
      const target = route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution));
      for (const [name, recordName] of [['Root', undefined], ['Www', 'www']] as const) {
        new route53.ARecord(this, `${name}Ipv4`, { zone, recordName, target });
        new route53.AaaaRecord(this, `${name}Ipv6`, { zone, recordName, target });
      }
    }

    const deployRole = this.deployRole(props.githubSubject);
    bucket.grantReadWrite(deployRole);
    bucket.grantDelete(deployRole);
    distribution.grantCreateInvalidation(deployRole);

    this.budgetAlert(props.alertEmail, props.monthlyBudgetUsd);

    new CfnOutput(this, 'SiteUrl', {
      value: `https://${props.domain || distribution.distributionDomainName}`,
    });
    // Copy these three into GitHub's repository variables.
    new CfnOutput(this, 'AwsRoleArn', { value: deployRole.roleArn });
    new CfnOutput(this, 'SiteBucketName', { value: bucket.bucketName });
    new CfnOutput(this, 'CloudfrontDistributionId', { value: distribution.distributionId });
  }

  private firewall() {
    const metrics = (metricName: string) => ({
      cloudWatchMetricsEnabled: true,
      sampledRequestsEnabled: true,
      metricName,
    });
    const managedRules = [
      'AWSManagedRulesAmazonIpReputationList',
      'AWSManagedRulesCommonRuleSet',
      'AWSManagedRulesKnownBadInputsRuleSet',
    ];

    return new wafv2.CfnWebACL(this, 'Firewall', {
      scope: 'CLOUDFRONT',
      defaultAction: { allow: {} },
      visibilityConfig: metrics('GeckosFirewall'),
      rules: managedRules.map((name, priority) => ({
        name,
        priority,
        overrideAction: { none: {} },
        statement: { managedRuleGroupStatement: { vendorName: 'AWS', name } },
        visibilityConfig: metrics(name),
      })),
    });
  }

  private wwwRedirect(domain: string) {
    return new cloudfront.Function(this, 'WwwRedirect', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(`function handler(event) {
  var request = event.request;
  if (request.headers.host.value !== 'www.${domain}') return request;
  return {
    statusCode: 301,
    statusDescription: 'Moved Permanently',
    headers: { location: { value: 'https://${domain}' + request.uri } },
  };
}`),
    });
  }

  private deployRole(githubSubject: string) {
    const provider = new iam.OidcProviderNative(this, 'GitHub', {
      url: `https://${GITHUB_ISSUER}`,
      clientIds: ['sts.amazonaws.com'],
    });

    return new iam.Role(this, 'DeployRole', {
      description: 'Lets GitHub Actions publish the site from the main branch',
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(provider.oidcProviderArn, {
        StringEquals: {
          [`${GITHUB_ISSUER}:aud`]: 'sts.amazonaws.com',
          [`${GITHUB_ISSUER}:sub`]: githubSubject,
        },
      }),
    });
  }

  private budgetAlert(address: string, amount: number) {
    new budgets.CfnBudget(this, 'Budget', {
      budget: {
        budgetType: 'COST',
        timeUnit: 'MONTHLY',
        budgetLimit: { amount, unit: 'USD' },
        // Count spending even while sign-up credits are paying for it.
        costTypes: { includeCredit: false },
      },
      notificationsWithSubscribers: [
        {
          notification: {
            notificationType: 'ACTUAL',
            comparisonOperator: 'GREATER_THAN',
            threshold: 100,
          },
          subscribers: [{ subscriptionType: 'EMAIL', address }],
        },
      ],
    });
  }
}
