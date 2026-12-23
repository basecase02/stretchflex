#!/usr/bin/env bash
# Builds and deploys the new email system (infra/notify.yaml) as its own stack.
# usage: bash infra/deploy-notify.sh [Key=Value ...]   e.g. Running=yes
#   Every name carries Stage (default "test"). Parameters not given keep their current values.
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
PROFILE="${AWS_PROFILE:-basecase02}"
REGION="${AWS_REGION:-ap-southeast-2}"
STAGE="${STAGE:-test}"
STACK="raymancini-stretchflex-${STAGE}-notify"
BUCKET="${CODE_BUCKET:-aws-sam-cli-managed-default-samclisourcebucket-nesh35f7s3wp}"

node infra/test-notify.mjs
rm -rf .aws-sam/notify && mkdir -p .aws-sam/notify
# The AWS SDK is bundled (not taken from the Lambda runtime) so email attachments are certain to work.
npx esbuild api/notify/handler.ts --bundle --platform=node --format=esm --target=node22 --minify \
  --banner:js="import { createRequire } from 'module'; const require = createRequire(import.meta.url);" \
  --outfile=.aws-sam/notify/index.mjs --log-level=warning
aws cloudformation package --profile "$PROFILE" --region "$REGION" \
  --template-file infra/notify.yaml --s3-bucket "$BUCKET" --s3-prefix "${STACK}" \
  --output-template-file .aws-sam/notify.packaged.yaml >/dev/null
aws cloudformation deploy --profile "$PROFILE" --region "$REGION" \
  --template-file .aws-sam/notify.packaged.yaml --stack-name "$STACK" \
  --capabilities CAPABILITY_NAMED_IAM --no-fail-on-empty-changeset \
  --parameter-overrides Stage="$STAGE" "$@"
aws cloudformation describe-stacks --profile "$PROFILE" --region "$REGION" --stack-name "$STACK" \
  --query "Stacks[0].Outputs" --output table
