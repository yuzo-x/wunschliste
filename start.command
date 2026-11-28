#!/bin/bash
# Startet die Wunschliste lokal auf dem Mac (Doppelklick im Finder).
cd "$(dirname "$0")" || exit 1
( sleep 2 && open "http://localhost:8000" ) &
python3 server.py
read -p "Enter zum Schließen..."
