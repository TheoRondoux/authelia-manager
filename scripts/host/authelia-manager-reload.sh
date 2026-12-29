#!/bin/bash
# Exécuté sur l'hôte par systemd quand le manager demande un rechargement.
# Le dossier "result" doit être monté en lecture seule dans le conteneur.
set -u

base=/var/lib/authelia-manager
request="$base/request/request"

# Le dossier "request" est écrit par le conteneur : on ne suit pas les liens
# et on ne garde du contenu que les caractères d'un identifiant.
[ -f "$request" ] && [ ! -L "$request" ] || exit 0
id=$(head -c 64 "$request" | tr -cd 'a-f0-9-')

if output=$(/usr/local/bin/reload-authelia.sh 2>&1); then
    status=ok
else
    status=error
fi

printf '%s %s\n%s\n' "$id" "$status" "$output" > "$base/result/result.tmp"
chmod 644 "$base/result/result.tmp"
mv -f "$base/result/result.tmp" "$base/result/result"
