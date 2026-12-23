#!/usr/bin/env bash
# Builds and publishes a TEST copy of the site: stack raymancini-stretchflex-test, on its own
# CloudFront address (no domain). Same Acuity and Square accounts as the live site, so a booking
# made on it is a real booking: use a test coupon, then cancel it.
#   bash scripts/deploy-test.sh              build + infra + upload
#   bash scripts/deploy-test.sh --site-only  build + upload (no CloudFormation change)
# What makes it a test copy:
#   - the pages are built with NEXT_PUBLIC_SITE_ENV=test: no Google Tag Manager or Meta Pixel,
#     and robots.txt and every page tell search engines to stay away
#   - its scheduled runs (gift sweep, midnight gifts, unanswered bookings) are off (Jobs=off)
#   - it leaves the stretchflex.au email identity to the live stack (OwnsMailIdentity=no)
#   - contact form messages and the studio sign-in go to Basecase (CONTACT_EMAIL)
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
export AWS_PROFILE="${AWS_PROFILE:-basecase02}" AWS_REGION=ap-southeast-2
STACK="raymancini-stretchflex-test"
BUCKET="${CODE_BUCKET:-aws-sam-cli-managed-default-samclisourcebucket-nesh35f7s3wp}"
CONTACT_EMAIL="${CONTACT_EMAIL:-info@basecasetech.com.au}"

out() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text 2>/dev/null || true; }

echo "==> Building pages (test copy)"
NEXT_PUBLIC_SITE_ENV=test npx next build >/dev/null
echo "==> Resizing images"
node scripts/build-images.mjs

deploy() {
  aws cloudformation deploy --template-file .aws-sam/test.packaged.yaml --stack-name "$STACK" \
    --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM CAPABILITY_AUTO_EXPAND --no-fail-on-empty-changeset \
    --tags project=raymancini site=stretchflex env=test \
    --parameter-overrides Env=test KeysEnv=prod Jobs=off OwnsMailIdentity=no \
      "ContactEmail=$CONTACT_EMAIL" "MailFrom=StretchFLEX test <gifts@stretchflex.au>" "SiteOrigin=$1"
}

if [ "${1:-}" != "--site-only" ]; then
  echo "==> Deploying stack $STACK"
  node infra/build.mjs stretchflex.au
  node scripts/build-api.mjs
  aws cloudformation package --template-file infra/template.yaml --s3-bucket "$BUCKET" --s3-prefix "$STACK" \
    --output-template-file .aws-sam/test.packaged.yaml >/dev/null
  CF=$(out CloudFrontDomain)
  if [ -z "$CF" ] || [ "$CF" = "None" ]; then
    # First deploy: the address only exists once CloudFront has made it, so deploy, then again with it.
    deploy ""
    CF=$(out CloudFrontDomain)
  fi
  deploy "https://$CF"
fi

SITE_BUCKET=$(out SiteBucketName); DIST=$(out DistributionId)
echo "==> Uploading to s3://$SITE_BUCKET"
aws s3 sync out/_next "s3://$SITE_BUCKET/_next" --delete --cache-control "public,max-age=31536000,immutable" --only-show-errors
aws s3 sync out/_img "s3://$SITE_BUCKET/_img" --delete --cache-control "public,max-age=31536000,immutable" --only-show-errors
aws s3 sync out "s3://$SITE_BUCKET" --delete --exclude "_next/*" --exclude "_img/*" --exclude "feed" --exclude "comments/feed" \
  --cache-control "public,max-age=0,must-revalidate" --only-show-errors
for f in feed comments/feed; do
  aws s3 cp "out/$f" "s3://$SITE_BUCKET/$f" --content-type "application/rss+xml; charset=UTF-8" --cache-control "public,max-age=0,must-revalidate" --only-show-errors
done

echo "==> Clearing the CloudFront cache"
aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*" --query Invalidation.Id --output text
echo "==> Test copy at https://$(out CloudFrontDomain)/book-your-session"
