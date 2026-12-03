#!/usr/bin/env bash
set -e
npx -y firebase-tools deploy --only firestore:rules,hosting --project gen-lang-client-0312185195
