#!/bin/sh
# compactar.sh <entrada.glb> <saida.glb> [qualidade da cor] : quantiza a malha e passa as texturas para webp
# precisa do pacote npm @gltf-transform/cli no PATH (ou em $GLTFT)
set -e
G=${GLTFT:-gltf-transform}; T=$(mktemp -d)
$G quantize "$1" "$T/a.glb" --quantize-normal 8 --quantize-texcoord 14 >/dev/null
$G webp "$T/a.glb" "$T/b.glb" --slots "baseColorTexture" --quality "${3:-72}" >/dev/null
$G webp "$T/b.glb" "$2" --slots "{normalTexture,occlusionTexture,metallicRoughnessTexture}" --quality 78 >/dev/null
rm -r "$T"; ls -la "$2"
