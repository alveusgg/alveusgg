#!/bin/bash
set -e

set_env() {
  local key=$1 value=$2 file=$3
  if [ -z "$file" ]; then
    printf 'set_env: env file is required\n' >&2
    exit 1
  fi
  if [ ! -f "$file" ]; then
    printf 'set_env: env file not found: %s\n' "$file" >&2
    exit 1
  fi

  # Check if the file contains an existing (potentially empty) assignment for the key.
  if grep -q "^${key}=" "$file"; then
    # Replace the first assignment for the key and remove any subsequent duplicates.
    KEY="$key" VALUE="$value" perl -i -ne '
      if (/^$ENV{KEY}=/) {
        print "$ENV{KEY}=$ENV{VALUE}\n" unless $done++;
        next;
      }
      print;
    ' "$file"
  else
    # Add the new assignment at the end of the file with a preceding newline if necessary.
    if [ -s "$file" ] && [ -n "$(tail -c1 "$file")" ]; then
      echo >> "$file"
    fi
    printf '%s=%s\n' "$key" "$value" >> "$file"
  fi
}

DONATIONS_SHARED_KEY="$(openssl rand -base64 32)"
CHATBOT_SHARED_KEY="$(openssl rand -base64 32)"

# Generate a Web Push VAPID key pair (P-256), equivalent to `pnpx web-push generate-vapid-keys`.
read -r VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY < <(
  node -p '
    const ecdh = require("crypto").createECDH("prime256v1"); ecdh.generateKeys();
    const privateKey = Buffer.from(ecdh.getPrivateKey("hex").padStart(64, "0"), "hex");
    `${ecdh.getPublicKey("base64url")} ${privateKey.toString("base64url")}`
  '
)

cp apps/website/.env.example apps/website/.env
set_env NEXTAUTH_SECRET "$(openssl rand -base64 32)" apps/website/.env
set_env CRON_SECRET "$(openssl rand -base64 32)" apps/website/.env
set_env NEXT_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY "$VAPID_PUBLIC_KEY" apps/website/.env
set_env WEB_PUSH_VAPID_PRIVATE_KEY "$VAPID_PRIVATE_KEY" apps/website/.env
set_env TRPC_API_SHARED_KEY "donations:$DONATIONS_SHARED_KEY,chatbot:$CHATBOT_SHARED_KEY" apps/website/.env
set_env DONATIONS_MANAGER_API_KEY_LABEL donations apps/website/.env
set_env DATA_ENCRYPTION_PASSPHRASE "$(openssl rand -base64 24)" apps/website/.env
set_env DATA_ENCRYPTION_KEYS "k1:$(openssl rand -base64 32)" apps/website/.env
set_env DATA_BLIND_INDEX_KEY "$(openssl rand -base64 32)" apps/website/.env

cp apps/database/.env.example apps/database/.env

cp apps/donations/worker/.env.example apps/donations/worker/.env
set_env SHARED_KEY "$DONATIONS_SHARED_KEY" apps/donations/worker/.env

cp apps/chatbot/.env.example apps/chatbot/.env
set_env SHARED_KEY "$CHATBOT_SHARED_KEY" apps/chatbot/.env
