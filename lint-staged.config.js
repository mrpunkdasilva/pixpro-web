module.exports = {
  '*.{ts,html}': ['eslint --fix', 'prettier --write'],
  '*.{json,md,yml,yaml,scss,css}': ['prettier --write'],
};
