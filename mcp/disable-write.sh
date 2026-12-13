#!/bin/bash
# Back to read-only for everyone:  bash disable-write.sh
set -e
PROJECT=fsw-workshop-7e4ab; REGION=europe-west1; SVC=shopflo-mcp; SA=shopflo-mcp@$PROJECT.iam.gserviceaccount.com
gcloud config set project $PROJECT >/dev/null
gcloud run services update $SVC --region $REGION --update-env-vars ENABLE_WRITE=0 --quiet
gcloud projects add-iam-policy-binding $PROJECT --member=serviceAccount:$SA --role=roles/datastore.viewer --condition=None >/dev/null
gcloud projects remove-iam-policy-binding $PROJECT --member=serviceAccount:$SA --role=roles/datastore.user --condition=None >/dev/null
echo "Read-only again."
