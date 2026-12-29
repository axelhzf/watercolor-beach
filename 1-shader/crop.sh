#!/bin/sh
# crop.sh in out x y w h  -> enlarged x2
sips -c $6 $5 --cropOffset $4 $3 "$1" --out "$2" >/dev/null; sips -z $(($6*2)) $(($5*2)) "$2" >/dev/null
