# AWS setup

Creates everything the site needs in AWS: a private S3 bucket, CloudFront, a $1 budget alert, and a role that lets GitHub publish from `main` without stored keys. With a domain set, it also adds the HTTPS certificate and DNS records.

New-style AWS accounts (with projects and a spend limit) only allow most services in one home region, `us-east-2` for US accounts. Everything is deployed from there. Don't activate "advanced features" to get around this: it can't be undone and removes the spend limit.

## First launch

You need an AWS account on the **Paid** plan.

1. Sign in to AWS and open **CloudShell** (the `>_` icon in the top bar). Run:

   ```sh
   git clone https://github.com/Jon-C12/web-geckos.git
   cd web-geckos/infra
   npm ci
   npm run bootstrap
   npm run deploy
   ```

   Type `y` when asked to approve the changes. At the end it prints four values.

2. In the AWS console, open **CloudFront**, choose the new distribution, and switch its pricing plan to **Free** ($0/month). This attaches a firewall and means no overage charges.

3. In GitHub, open **Settings > Secrets and variables > Actions > Variables** and add:

   | Name | Value printed by the deploy |
   |---|---|
   | `SITE_BUCKET` | `SiteBucketName` |
   | `CLOUDFRONT_DISTRIBUTION_ID` | `CloudfrontDistributionId` |
   | `AWS_ROLE_ARN` | `AwsRoleArn` |

4. In GitHub, open **Actions > Deploy > Run workflow**. When it finishes, open the `SiteUrl` address.

## Adding the domain

1. Buy the domain in Route 53 and wait until it shows as registered.
2. Set `domain` in `config.ts`, and merge that to `main`.
3. In CloudShell, run:

   ```sh
   cd ~/web-geckos && git pull
   cd infra && npm ci && npm run deploy
   ```

   This requests the HTTPS certificate and waits for AWS to approve it.

4. In CloudFront, open **Manage plan** for the distribution and attach the domain's hosted zone, so DNS is covered too.

## Changing things later

Merging to `main` publishes the website, but not changes in this folder. For those, repeat step 3 above. It lists permission changes for approval first. `npm test` checks the setup still fits CloudFront's Free plan.
