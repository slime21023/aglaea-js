#!/usr/bin/env bash
# Tags the current commit plus the built file, then creates the GitHub release. Run by .github/workflows/release.yml.
# jsDelivr and npx read files from the tag, so dist/ is committed there and stays out of main.
set -euo pipefail

file=dist/aglaea.min.js
export GIT_AUTHOR_NAME='github-actions[bot]' GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL

# A published tag never changes. If an earlier run stopped after the tag, only the release is left to make.
if [ -z "$(git ls-remote --tags origin "refs/tags/$TAG")" ]; then
  npm run build
  git checkout --quiet --detach
  git add --force "$file"
  git commit --quiet --message "Release $TAG"
  git tag "$TAG"
  git push origin "refs/tags/$TAG"
else
  git fetch --force origin "refs/tags/$TAG:refs/tags/$TAG"
fi
git checkout --quiet --force "$TAG" -- "$file"

sri="sha384-$(openssl dgst -sha384 -binary "$file" | base64 -w0)"
(cd dist && sha256sum aglaea.min.js > aglaea.min.js.sha256)
cat > dist/notes.md <<NOTES
在報告的 \`<head>\` 加入：

\`\`\`html
<script src="https://cdn.jsdelivr.net/gh/slime21023/aglaea-js@$TAG/$file" integrity="$sri" crossorigin="anonymous"></script>
\`\`\`

檢查報告，或把函式庫嵌進報告：

\`\`\`sh
npx github:slime21023/aglaea-js#$TAG check report.html
npx github:slime21023/aglaea-js#$TAG inline report.html
\`\`\`

也可以下載附件 \`aglaea.min.js\`，放在報告旁邊使用。文件：[English](https://github.com/slime21023/aglaea-js/blob/$TAG/README.md)、[繁體中文](https://github.com/slime21023/aglaea-js/blob/$TAG/README.zh-TW.md)。給 agent 的閱讀入口：https://raw.githubusercontent.com/slime21023/aglaea-js/$TAG/llms.txt
NOTES

flags=()
case "$TAG" in *-*) flags+=(--prerelease) ;; esac
# Without a starting tag, GitHub lists every pull request again, because release tags are not on main.
previous=$(gh release list --exclude-drafts --limit 1 --json tagName --jq '.[0].tagName // empty')
if [ -n "$previous" ]; then flags+=(--notes-start-tag "$previous"); fi
gh release create "$TAG" "$file" "$file.sha256" --verify-tag --title "$TAG" --notes-file dist/notes.md --generate-notes "${flags[@]}"
