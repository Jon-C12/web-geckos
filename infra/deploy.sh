#!/usr/bin/env bash
# Deploys the AWS setup from the account's home region. CloudFront's firewall and
# certificate can only live in us-east-1, where this kind of account doesn't allow
# CloudFormation, so this script looks after those two and passes them in.
set -euo pipefail
cd "$(dirname "$0")"
args=()

acl=$(aws cloudfront list-distributions --output text \
  --query "DistributionList.Items[?Comment=='The Geckos website'].WebACLId | [0]")
if [[ "$acl" == arn:* ]]; then
  echo "Keeping the firewall attached to the site."
  args+=(-c "webAclArn=$acl")
fi

domain=$(node --import tsx -e "import('./config.ts').then((m) => console.log(m.config.domain))")
if [[ -n "$domain" ]]; then
  acm() { aws acm "$@" --region us-east-1 --output text; }

  cert=$(acm list-certificates --query "CertificateSummaryList[?DomainName=='$domain'].CertificateArn | [0]")
  if [[ "$cert" != arn:* ]]; then
    echo "Requesting an HTTPS certificate for $domain."
    cert=$(acm request-certificate --domain-name "$domain" \
      --subject-alternative-names "www.$domain" --validation-method DNS --query CertificateArn)
  fi

  if [[ $(acm describe-certificate --certificate-arn "$cert" --query Certificate.Status) != ISSUED ]]; then
    zone=$(aws route53 list-hosted-zones-by-name --dns-name "$domain" --output text \
      --query "HostedZones[?Name=='$domain.' && Config.PrivateZone==\`false\`].Id | [0]")
    [[ "$zone" == /hostedzone/* ]] || { echo "No Route 53 hosted zone found for $domain." >&2; exit 1; }

    # The records that prove we own the domain take a few seconds to appear.
    for _ in {1..20}; do
      records=$(acm describe-certificate --certificate-arn "$cert" \
        --query "Certificate.DomainValidationOptions[].ResourceRecord.[Name,Value]")
      [[ $(grep -c acm-validations <<<"$records") -ge 2 ]] && break
      sleep 3
    done
    while read -r name value; do
      aws route53 change-resource-record-sets --hosted-zone-id "$zone" --output text --query ChangeInfo.Status \
        --change-batch "{\"Changes\":[{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"$name\",\"Type\":\"CNAME\",\"TTL\":300,\"ResourceRecords\":[{\"Value\":\"$value\"}]}}]}"
    done <<<"$records"

    echo "Waiting for AWS to approve the certificate. This can take several minutes."
    acm wait certificate-validated --certificate-arn "$cert"
  fi
  args+=(-c "certificateArn=$cert")
fi

npx cdk deploy "${args[@]}"
