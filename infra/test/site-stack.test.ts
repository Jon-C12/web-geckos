import assert from 'node:assert/strict';
import { test } from 'node:test';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { config } from '../config.ts';
import { SiteStack } from '../lib/site-stack.ts';

const synth = (domain: string) =>
  Template.fromStack(
    new SiteStack(new App(), 'Test', {
      ...config,
      domain,
      env: { account: '123456789012', region: 'us-east-1' },
    }),
  );
const plain = synth('');
const withDomain = synth('example.com');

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
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: { WebACLId: Match.anyValue() },
    });
    template.resourceCountIs('AWS::CloudFront::CachePolicy', 0);
    template.resourceCountIs('AWS::CloudFront::ResponseHeadersPolicy', 0);
    template.resourceCountIs('AWS::CloudFront::OriginRequestPolicy', 0);
    const [acl] = Object.values(template.findResources('AWS::WAFv2::WebACL'));
    assert.ok(acl.Properties.Rules.length <= 5);
  }
});

test('the domain is only set up when configured', () => {
  plain.resourceCountIs('AWS::CertificateManager::Certificate', 0);
  plain.resourceCountIs('AWS::Route53::RecordSet', 0);
  withDomain.resourceCountIs('AWS::Route53::RecordSet', 4);
  withDomain.hasResourceProperties('AWS::CloudFront::Distribution', {
    DistributionConfig: { Aliases: ['example.com', 'www.example.com'] },
  });
});

test('www redirects to the main domain', () => {
  const [fn] = Object.values(withDomain.findResources('AWS::CloudFront::Function'));
  const handler = new Function(`${fn.Properties.FunctionCode}; return handler;`)();
  const request = (host: string) => ({ request: { uri: '/a', headers: { host: { value: host } } } });
  assert.equal(handler(request('www.example.com')).headers.location.value, 'https://example.com/a');
  assert.equal(handler(request('example.com')).uri, '/a');
});
