#!/usr/bin/env bash
# Builds the website for the VPS and packs it. Run from Git Bash on the PC:
#
#   bash web/scripts/release-build.sh <out.tgz>
#
# Then deploy it with web/scripts/deploy-web.ps1. The build env is fixed here,
# not typed by hand: the API base is empty (each host calls its own /api/) and
# both host URLs are baked in. The hosts are required, so a release always names
# the hosts it was built for; nothing falls back to an old address.
#
#   SITE_URL=https://symamlaw.com STAFF_URL=https://admin.symamlaw.com OFFLINE_ADMISSION=1 COURSES=1 SHOP=1 \
#     bash web/scripts/release-build.sh <out.tgz>
#
# Under Git Bash an empty variable reaches Next; in PowerShell `$env:X=''`
# deletes it and web/.env.local's localhost URL would win.
set -euo pipefail

out=${1:?usage: release-build.sh <out.tgz>}
site=${SITE_URL:?set SITE_URL to the student host, e.g. https://exam.symamlaw.com}
staff=${STAFF_URL:?set STAFF_URL to the admin host, e.g. https://admin.symamlaw.com}
# The offline admission pages are compiled in or out at build time, and must match the API's OFFLINE_ADMISSION_ENABLED.
# Required, with no default: on 22 Nov 2026 a release built without it hid the whole offline admission section.
offline=${OFFLINE_ADMISSION:?set OFFLINE_ADMISSION=1 (offline admission on, as in production since 15 Nov) or 0}
case "$offline" in
  1|0) ;;
  *) echo "OFFLINE_ADMISSION must be 1 or 0, not \"$offline\"" >&2; exit 1 ;;
esac

# Online courses (docs/courses/course-feature-plan.md): off unless COURSES=1. The sample-data preview of stage U must never
# reach a release: it would show made-up courses and take no real payments.
courses=${COURSES:-0}
case "$courses" in
  1|0) ;;
  *) echo "COURSES must be 1 or 0, not \"$courses\"" >&2; exit 1 ;;
esac
# The bookstore (docs/bookstore) is compiled in or out at build time and must match the API's SHOP_ENABLED. Required, with
# no default, for the same reason as OFFLINE_ADMISSION: a release built without it would leave every bookstore page out.
shop=${SHOP:?set SHOP=1 (bookstore on) or 0, matching SHOP_ENABLED on the API}
case "$shop" in
  1|0) ;;
  *) echo "SHOP must be 1 or 0, not \"$shop\"" >&2; exit 1 ;;
esac
if [ -n "${NEXT_PUBLIC_LMS_PREVIEW:-}" ]; then
  echo "NEXT_PUBLIC_LMS_PREVIEW is set: the course preview runs on sample data and is for the dev server only." >&2
  exit 1
fi

root=$(git rev-parse --show-toplevel)
web="$root/web"
. "$web/scripts/release-checks.sh"

if [ -n "$(git -C "$root" status --porcelain)" ]; then
  echo "Commit or stash first: a release is built from a clean commit." >&2
  exit 1
fi
lock="$root/.heavy.lock"
if [ -e "$lock" ]; then
  echo "Heavy lock held by: $(cat "$lock")" >&2
  exit 1
fi
echo "release-build $(date -Iseconds)" > "$lock"
trap 'rm -f "$lock"' EXIT

cd "$web"
rm -rf .next
NEXT_PUBLIC_API_BASE_URL= \
NEXT_PUBLIC_SITE_URL="$site" \
NEXT_PUBLIC_STAFF_URL="$staff" \
NEXT_PUBLIC_GOOGLE_ENABLED=true \
NEXT_PUBLIC_OFFLINE_ADMISSION="$offline" \
NEXT_PUBLIC_COURSES="$courses" \
NEXT_PUBLIC_SHOP="$shop" \
NEXT_PUBLIC_LMS_PREVIEW= \
  npm run build

# Lay the release out as it runs on the box, then check that layout.
mkdir -p .next/standalone/.next
rm -rf .next/standalone/.next/static
cp -r .next/static .next/standalone/.next/static
check_release "$web/.next/standalone" "$site" "$staff"

native=$(find .next/standalone -name '*.node' -not -path '*/sharp-win32-x64/*')
if [ -n "$native" ]; then
  echo "Native modules besides sharp-win32-x64 (need a Linux build):" >&2
  echo "$native" >&2
  exit 1
fi

tar --force-local -czf "$out" --exclude='./node_modules/@img/sharp-win32-x64' -C .next/standalone . -C "$web" public
echo "commit $(git -C "$root" rev-parse --short HEAD), build $(cat .next/BUILD_ID)"
echo "package $out"
echo "sha256 $(sha256sum "$out" | cut -c1-64)"
