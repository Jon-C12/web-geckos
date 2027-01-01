# AWS setup

Creates everything the site needs in AWS: a private S3 bucket, CloudFront with a firewall, a $1 budget alert, and a role that lets GitHub publish from `main` without stored keys. With a domain set, it also adds the HTTPS certificate and DNS records.

## First launch

You need an AWS account on the **Paid** plan, with MFA turned on.

1. Sign in to AWS, switch the region to **US East (N. Virginia)**, and open **CloudShell** (the `>_` icon in the top bar). Run:

   ```sh
   git clone https://github.com/Jon-C12/web-geckos.git
   cd web-geckos/infra
   npm ci
   npm run bootstrap
   npm run deploy
   ```

   Type `y` when asked to approve the changes. At the end it prints four values.

2. **Do this right away:** in the AWS console, open **CloudFront**, choose the new distribution, and switch its pricing plan to **Free** ($0/month). Until then the firewall is billed separately, at about $8 a month, charged by the hour.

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

4. In CloudFront, open **Manage plan** for the distribution and attach the domain's hosted zone, so DNS is covered too.

## Changing things later

Merging to `main` publishes the website, but not changes in this folder. For those, repeat step 3 above. `npm run diff` shows what would change first, and `npm test` checks the setup still fits CloudFront's Free plan.
