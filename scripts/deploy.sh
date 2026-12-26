#!/usr/bin/env bash
# Build the site and publish it to AWS (Basecase account, Sydney): the LIVE site, stretchflex.au.
#   bash scripts/deploy.sh              build + infra + upload
#   bash scripts/deploy.sh --preview    build the server code and show what CloudFormation would change; changes nothing
#   bash scripts/deploy.sh --site-only  build + upload (no CloudFormation change)
#   bash scripts/deploy.sh --api-only   server code + infra only: the site's pages are not built or uploaded
# Settings: STACK (default raymancini-stretchflex-prod), AWS_PROFILE (default basecase02),
# and in infra/deploy.env: DOMAIN, CERT_ARN, ZONE_ID, WEB_DOMAIN, WEB_CERT_ARN.
# Uses the AWS CLI only (cloudformation package + deploy), as scripts/deploy-test.sh does for the test copy.
# Parameters not named here (MailFrom, ContactEmail, MailDomain, RoleBoundaryName, Env, KeysEnv, Jobs,
# OwnsMailIdentity) keep the stack's current values, or the template's defaults (the live ones) when new.
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
export AWS_PROFILE="${AWS_PROFILE:-basecase02}" AWS_REGION=ap-southeast-2
STACK="${STACK:-raymancini-stretchflex-prod}"
BUCKET="${CODE_BUCKET:-aws-sam-cli-managed-default-samclisourcebucket-nesh35f7s3wp}"
DOMAIN="" CERT_ARN="" ZONE_ID="" WEB_DOMAIN="" WEB_CERT_ARN=""
[ -f infra/deploy.env ] && . infra/deploy.env
MODE="${1:-}"

out() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }

if [ "$MODE" != "--preview" ] && [ "$MODE" != "--api-only" ]; then
  echo "==> Building pages"
  npx next build >/dev/null
  echo "==> Resizing images"
  node scripts/build-images.mjs
fi

if [ "$MODE" != "--site-only" ]; then
  echo "==> Packaging stack $STACK"
  node infra/build.mjs stretchflex.au
  node scripts/build-api.mjs
  mkdir -p .aws-sam
  aws cloudformation package --template-file infra/template.yaml --s3-bucket "$BUCKET" --s3-prefix "$STACK" \
    --output-template-file .aws-sam/prod.packaged.yaml >/dev/null
  # Where the site lives, for links in gift emails and the Square return address.
  if [ -n "$WEB_DOMAIN" ]; then ORIGIN="https://$WEB_DOMAIN"; elif [ -n "$DOMAIN" ]; then ORIGIN="https://$DOMAIN"; else
    ORIGIN="https://$(out CloudFrontDomain)"; fi
  ARGS=(--template-file .aws-sam/prod.packaged.yaml --stack-name "$STACK"
    --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM CAPABILITY_AUTO_EXPAND --no-fail-on-empty-changeset
    --tags project=raymancini site=stretchflex env=prod
    --parameter-overrides "DomainName=$DOMAIN" "CertificateArn=$CERT_ARN" "HostedZoneId=$ZONE_ID" "WebDomain=$WEB_DOMAIN"
      "WebCertificateArn=$WEB_CERT_ARN" "SiteOrigin=$ORIGIN")
  if [ "$MODE" = "--preview" ]; then
    echo "==> What would change (nothing is applied)"
    aws cloudformation deploy "${ARGS[@]}" --no-execute-changeset >/dev/null
    CS=$(aws cloudformation list-change-sets --stack-name "$STACK" --query "reverse(sort_by(Summaries,&CreationTime))[0].ChangeSetName" --output text)
    aws cloudformation describe-change-set --stack-name "$STACK" --change-set-name "$CS" \
      --query "Changes[].ResourceChange.[Action,LogicalResourceId,ResourceType,Replacement,join(',',Scope)]" --output table
    echo "Change set $CS left unapplied. Remove it with:"
    echo "  aws cloudformation delete-change-set --stack-name $STACK --change-set-name $CS"
    exit 0
  fi
  echo "==> Deploying stack $STACK"
  aws cloudformation deploy "${ARGS[@]}"
  if [ "$MODE" = "--api-only" ]; then echo "==> Server code deployed; the site's pages were not built or uploaded"; exit 0; fi
fi

BUCKET_SITE=$(out SiteBucketName); DIST=$(out DistributionId)

echo "==> Uploading to s3://$BUCKET_SITE"
# Hashed build files and resized images never change: cache them for a year.
aws s3 sync out/_next "s3://$BUCKET_SITE/_next" --delete --cache-control "public,max-age=31536000,immutable" --only-show-errors
aws s3 sync out/_img "s3://$BUCKET_SITE/_img" --delete --cache-control "public,max-age=31536000,immutable" --only-show-errors
aws s3 sync out "s3://$BUCKET_SITE" --delete --exclude "_next/*" --exclude "_img/*" --exclude "feed" --exclude "comments/feed" \
  --cache-control "public,max-age=0,must-revalidate" --only-show-errors
for f in feed comments/feed; do
  aws s3 cp "out/$f" "s3://$BUCKET_SITE/$f" --content-type "application/rss+xml; charset=UTF-8" --cache-control "public,max-age=0,must-revalidate" --only-show-errors
done

echo "==> Clearing the CloudFront cache"
aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --query Invalidation.Id --output text
echo "==> Live at https://$(out CloudFrontDomain)${WEB_DOMAIN:+ and https://$WEB_DOMAIN}"
