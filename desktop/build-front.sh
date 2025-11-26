#!/bin/bash
set -e

cd ../front
npm run build
cd ../desktop
mkdir -p ./frontend
rm -rf ./frontend/dist
cp -r ../front/dist ./frontend/dist
