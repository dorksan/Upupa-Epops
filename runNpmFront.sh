#!/bin/bash
cd front/
npm install >> 1
npm run build >> 1 
node server.js >> 1
xdg-open http://localhost:8080
