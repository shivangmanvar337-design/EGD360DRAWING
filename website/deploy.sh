#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="gen-lang-client-0312185195"

echo "Deploying Firebase Database, both configured Firestore databases, and Storage rules..."
npx -y firebase-tools deploy --only database,firestore,storage --project "$PROJECT_ID"

echo "Deploying EGD Drafting Studio Website Hosting..."
npx -y firebase-tools deploy --only hosting --project "$PROJECT_ID"

echo "Deployment commands completed. Verify the live Worker /health endpoint and test Developer/Student access on real devices."
