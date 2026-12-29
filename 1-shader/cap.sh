#!/bin/sh
# cap.sh name query...   captures into shots/1-shader
n=$1; shift
node ../tools/shot.mjs 5171 ../shots/1-shader/$n "$@"
