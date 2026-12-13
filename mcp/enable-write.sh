#!/bin/bash
# Turn on the writing tools (open / edit / close & pay) for the OWNER password, and optionally set a read-only password
# (e.g. for a brother). Run in Google Cloud Shell from this folder:  bash enable-write.sh
set -e
PROJECT=fsw-workshop-7e4ab; REGION=europe-west1; SVC=shopflo-mcp; SA=shopflo-mcp@$PROJECT.iam.gserviceaccount.com
gcloud config set project $PROJECT >/dev/null
# read + write on Firestore (the server itself only writes the way the app does, after the owner's yes)
gcloud projects add-iam-policy-binding $PROJECT --member=serviceAccount:$SA --role=roles/datastore.user --condition=None >/dev/null
gcloud projects remove-iam-policy-binding $PROJECT --member=serviceAccount:$SA --role=roles/datastore.viewer --condition=None >/dev/null 2>&1 || true
read -s -p "Read-only password for someone else (10+ characters, or just Enter to skip): " RP; echo
ENV="ENABLE_WRITE=1"
if [ -n "$RP" ]; then [ ${#RP} -ge 10 ] || { echo "Too short"; exit 1; }; ENV="^~~^ENABLE_WRITE=1~~READONLY_PASSWORD=$RP"; fi
gcloud run deploy $SVC --source . --region $REGION --service-account $SA --allow-unauthenticated --quiet --update-env-vars "$ENV"
echo; echo "Writing is ON for the owner password."; [ -n "$RP" ] && echo "Read-only password is set."
