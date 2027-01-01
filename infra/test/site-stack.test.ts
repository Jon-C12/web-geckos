import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { config } from '../config.ts';
import { SiteStack } from '../lib/site-stack.ts';

const synth = (domain: string, certificateArn?: string, webAclArn?: string) =>
  Template.fromStack(
    new SiteStack(new App(), 'Test', {
      ...config,
      domain,
      certificateArn,
      webAclArn,
      env: { account: '123456789012', region: config.region },
    }),
  );
const plain = synth('');
const CERT = 'arn:aws:acm:us-east-1:123456789012:certificate/test';
const ACL = 'arn:aws:wafv2:us-east-1:123456789012:global/webacl/test/1';
const withDomain = synth('example.com', CERT, ACL);

test('the bucket is private', () => {
  plain.hasResourceProperties('AWS::S3::Bucket', {
    PublicAccessBlockConfiguration: {
      BlockPublicAcls: true,
      BlockPublicPolicy: true,
      IgnorePublicAcls: true,
      RestrictPublicBuckets: true,
    },
  });
});

test('only the main branch of this repository can deploy', () => {
  plain.hasResourceProperties('AWS::IAM::Role', {
    AssumeRolePolicyDocument: {
      Statement: [
        Match.objectLike({
          Action: 'sts:AssumeRoleWithWebIdentity',
          Condition: {
            StringEquals: {
              'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
              'token.actions.githubusercontent.com:sub':
                'repo:Jon-C12@190243216/web-geckos@1519951235:ref:refs/heads/main',
            },
          },
        }),
      ],
    },
  });
});

test('the distribution fits the CloudFront Free plan', () => {
  for (const template of [plain, withDomain]) {
    template.resourceCountIs('AWS::CloudFront::CachePolicy', 0);
    template.resourceCountIs('AWS::CloudFront::ResponseHeadersPolicy', 0);
    template.resourceCountIs('AWS::CloudFront::OriginRequestPolicy', 0);
  }
});

test('a deploy keeps the firewall the Free plan attached', () => {
  withDomain.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: { WebACLId: ACL },
  });
});

test('everything can be created from the home region', () => {
  for (const template of [plain, withDomain]) {
    template.resourceCountIs('AWS::WAFv2::WebACL', 0);
    template.resourceCountIs('AWS::CertificateManager::Certificate', 0);
  }
  const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  assert.match(workflow, new RegExp(`aws-region: ${config.region}\\n`));
});

test('the domain is only set up when configured', () => {
  assert.throws(() => synth('example.com'), /needs a certificate/);
  plain.resourceCountIs('AWS::Route53::RecordSet', 0);
  withDomain.resourceCountIs('AWS::Route53::RecordSet', 4);
  withDomain.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: {
      Aliases: ['example.com', 'www.example.com'],
      ViewerCertificate: Match.objectLike({ AcmCertificateArn: CERT }),
    },
  });
});

test('www redirects to the main domain', () => {
  const [fn] = Object.values(withDomain.findResources('AWS::CloudFront::Function'));
  const handler = new Function(`${fn.Properties.FunctionCode}; return handler;`)();
  const request = (host: string) => ({ request: { uri: '/a', headers: { host: { value: host } } } });
  assert.equal(handler(request('www.example.com')).headers.location.value, 'https://example.com/a');
  assert.equal(handler(request('example.com')).uri, '/a');
});
