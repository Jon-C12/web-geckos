import { App } from 'aws-cdk-lib';
import { config } from './config.ts';
import { SiteStack } from './lib/site-stack.ts';

new SiteStack(new App(), 'GeckosSite', {
  ...config,
  // CloudFront certificates and firewalls must live in us-east-1.
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
});
