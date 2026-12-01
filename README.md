# Zotero Saver para Falkon

**Repositório:** https://github.com/DistintiveLab/Falkonero

## Documentação

📖 **https://distintivelab.github.io/Falkonero/** — instalação, uso, arquitetura,
diagnóstico e guia de desenvolvimento.

Este é um plugin para o navegador Falkon KDE para Zotero, baseado em https://github.com/zotero/zotero-connectors

Um botão na barra de ferramentas do Falkon salva a página atual diretamente no
Zotero desktop. O plugin é escrito em **QML** — funciona no Falkon empacotado
pelo Debian/Ubuntu e no Flatpak do Flathub, sem precisar de nenhuma compilação
especial (a versão 1 deste plugin era em Python e exigia um Falkon compilado
com suporte a plugins Python, que as distribuições não incluem; ela está
preservada em `attic/python/` apenas como referência).

## Requisitos

- Falkon (qualquer build recente — o suporte a plugins QML vem sempre ativado)
- Zotero desktop instalado e **aberto** (o plugin fala com o servidor local do
  Zotero em `http://127.0.0.1:23119/connector/`)

## Instalação

```bash
./install.sh
```

Ou manualmente:

```bash
mkdir -p ~/.local/share/falkon/plugins
cp -r zoterosaver ~/.local/share/falkon/plugins/
```

Depois ative o plugin no Falkon:

1. Abra **Preferências → Extensões**
2. Ative **Zotero Saver**
3. Reinicie o Falkon

## Uso

1. Abra o Zotero desktop
2. Navegue até a página que deseja salvar no Falkon
3. Clique no botão **Salvar no Zotero** na barra de ferramentas
4. Aguarde a notificação de confirmação

Se o Zotero estiver fechado, o plugin avisa para abri-lo.

## Como funciona

O fluxo imita o conector oficial do Zotero:

1. O plugin injeta um script (`extract.js`) na página para ler metadados
   embutidos — tags Highwire Press (`citation_*`), Dublin Core (`DC.*`),
   OpenGraph (`og:*`) e blocos JSON-LD — além do HTML da página, cookies e
   referrer.
2. Pergunta ao Zotero (`POST /connector/detect`) quais translators se aplicam
   à página.
3. Se algum translator se aplica, converte os metadados em um item Zotero
   (artigo de periódico quando há revista/DOI, livro quando há ISBN, página
   web como padrão) e envia via `POST /connector/saveItems`.
4. Se nenhum translator se aplica, salva a página como snapshot via
   `POST /connector/saveSnapshot`, como faz o conector oficial.

O resultado aparece como notificação do Falkon (incluindo o nome do translator
quando aplicável).

## Diagnóstico

- O plugin registra cada etapa no stderr do Falkon com o prefixo
  `[ZoteroSaver]` (tamanho do script de extração, campos encontrados,
  translators detectados, caminho de salvamento, erros). Para ver, rode
  `falkon` a partir de um terminal.
- O aviso `No popup to show` no terminal ao clicar no botão é um
  comportamento conhecido do Falkon para botões QML sem popup e é
  **inofensivo** — a ação do botão é executada normalmente.
- O Falkon (25.04) só aplica o ícone de um BrowserAction quando o botão tem
  um `popup` definido (o caminho do ícone é resolvido através do contexto do
  popup). O plugin contorna isso atribuindo um popup vazio temporário só
  durante a inicialização, então nenhuma janela popup é exibida ao clicar.

## Desenvolvimento

O mapeamento de metadados (`zoterosaver/zotero.js`) é JavaScript puro e pode
ser testado com Node:

```bash
node tests/test_mapping.js
```

## Estrutura

```
zoterosaver/
├── metadata.desktop   # metadados do plugin (X-Falkon-Type=Extension/Qml)
├── main.qml           # plugin: botão da barra e orquestração do fluxo
├── zotero.js          # cliente HTTP do conector + mapeamento (ES5, testável com node)
├── extract.js         # extração de metadados injetada na página
└── icon.svg           # ícone do botão e das notificações
install.sh             # instala o plugin no diretório do Falkon
tests/test_mapping.js  # testes do mapeamento (node)
attic/python/          # versão 1 em Python (somente referência)
```
