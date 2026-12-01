# Desenvolvimento

## Estrutura do repositório

```
zoterosaver/               # o plugin (único conteúdo instalado no Falkon)
├── metadata.desktop       # metadados (X-Falkon-Type=Extension/Qml, Icon)
├── main.qml               # PluginInterface: botão da barra e orquestração
├── zotero.js              # cliente HTTP do conector + mapeamento (ES5)
├── extract.js             # extração de metadados injetada na página
└── icon.svg               # ícone do botão, notificações e diálogo de extensões
install.sh                 # instala o plugin em ~/.local/share/falkon/plugins/
tests/test_mapping.js      # testes das funções puras (node)
docs/                      # este site (MkDocs + Material)
mkdocs.yml                 # configuração do site de documentação
attic/python/              # versão 1 em Python (somente referência, não instalada)
```

O diretório `zoterosaver/` deve conter **apenas** os arquivos do plugin QML —
é ele que o `install.sh` copia para o perfil do Falkon.

## Convenções

- **JavaScript do lado QML** (`zotero.js`) em ES5 estrito: `var`/`function`,
  sem arrow functions, template literals ou `const`/`let` — o engine JS do
  QML suporta um subconjunto da linguagem;
- **Código injetado na página** (`extract.js`) também em ES5, por segurança;
- Strings voltadas ao usuário em **pt-BR** (via `i18n()` no QML);
- Funções puras (mapeamento, decisão de caminho) ficam em `zotero.js` e são
  exportadas no fim do arquivo para testes em Node — o engine QML ignora o
  bloco `module.exports`.

## Testes

As funções puras de mapeamento são testadas com Node, sem dependências:

```bash
node tests/test_mapping.js
```

Validações úteis antes de commitar:

```bash
node --check zoterosaver/zotero.js
node --check zoterosaver/extract.js
qmllint zoterosaver/main.qml   # se o Qt6 estiver instalado
```

## Testando no Falkon

```bash
./install.sh   # copia para ~/.local/share/falkon/plugins/
falkon         # rode pelo terminal para ver os logs [ZoteroSaver]
```

## Releases

1. Atualize `X-Falkon-Version` em `zoterosaver/metadata.desktop`;
2. Commit e tag `vX.Y.Z`;
3. `gh release create vX.Y.Z` com um arquivo compactado do repositório
   (o usuário final só precisa do diretório `zoterosaver/` e do `install.sh`).

## Documentação

Este site é gerado com [MkDocs](https://www.mkdocs-material.io/) e publicado
automaticamente no GitHub Pages a cada push em `main` que toque em `docs/` ou
`mkdocs.yml` (ver `.github/workflows/docs.yml`). Para pré-visualizar localmente:

```bash
pip install mkdocs-material
mkdocs serve
```

## A versão Python (attic/)

A versão 1 do plugin, em Python (PySide6), está em `attic/python/` apenas como
referência histórica. Ela exige um Falkon compilado com suporte a plugins
Python, que as distribuições não fornecem — por isso foi substituída pela
versão QML.
