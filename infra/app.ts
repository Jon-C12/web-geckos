import { App } from 'aws-cdk-lib';
import { config } from './config.ts';
import { SiteStack } from './lib/site-stack.ts';

const app = new App();

new SiteStack(app, 'GeckosSite', {
  ...config,
  // Found by deploy.sh, because both live outside the home region.
  certificateArn: app.node.tryGetContext('certificateArn'),
  webAclArn: app.node.tryGetContext('webAclArn'),
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: config.region },
});
