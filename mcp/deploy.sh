#!/bin/bash
# ShopFlo MCP → Google Cloud Run. Run it in Google Cloud Shell, from this folder:  bash deploy.sh
# First time: makes a read-only service account, asks you for the connector password, deploys.
# Next times (code update): just deploys again; the password and sign-ins stay.
set -e
PROJECT=fsw-workshop-7e4ab; REGION=europe-west1; SVC=shopflo-mcp; SA=shopflo-mcp@$PROJECT.iam.gserviceaccount.com
gcloud config set project $PROJECT >/dev/null
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
if ! gcloud iam service-accounts describe $SA >/dev/null 2>&1; then
  gcloud iam service-accounts create shopflo-mcp --display-name="ShopFlo MCP (read only)"
fi
# read-only access to Firestore, nothing else
gcloud projects add-iam-policy-binding $PROJECT --member=serviceAccount:$SA --role=roles/datastore.viewer --condition=None >/dev/null
if gcloud run services describe $SVC --region $REGION >/dev/null 2>&1; then
  gcloud run deploy $SVC --source . --region $REGION --service-account $SA --allow-unauthenticated --quiet
else
  read -s -p "Choose the connector password (10+ characters): " PW; echo
  [ ${#PW} -ge 10 ] || { echo "Too short"; exit 1; }
  SECRET=$(openssl rand -base64 48 | tr -d '/+=\n')
  gcloud run deploy $SVC --source . --region $REGION --service-account $SA --allow-unauthenticated \
    --min-instances 0 --max-instances 2 --memory 512Mi --quiet \
    --set-env-vars "^~~^OWNER_PASSWORD=$PW~~TOKEN_SECRET=$SECRET"
fi
URL=$(gcloud run services describe $SVC --region $REGION --format='value(status.url)')
gcloud run services update $SVC --region $REGION --update-env-vars PUBLIC_URL=$URL --quiet >/dev/null
echo; echo "Connector URL:  $URL/mcp"
