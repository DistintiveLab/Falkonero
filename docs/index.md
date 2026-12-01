# Falkonero — Zotero Saver para Falkon

Plugin para o navegador [Falkon](https://falkon.org/) (KDE) que salva a página
atual diretamente no [Zotero](https://www.zotero.org/) desktop, com um clique.
Baseado no protocolo dos [conectores oficiais do Zotero](https://github.com/zotero/zotero-connectors).

O plugin é escrito em **QML**, então funciona no Falkon empacotado pelo
Debian/Ubuntu e no Flatpak do Flathub — sem precisar de nenhuma compilação
especial nem de suporte a plugins Python.

## Funcionalidades

- **Botão na barra de ferramentas** — "Salvar no Zotero" sempre à mão.
- **Extração de metadados embutidos** — lê tags Highwire Press (`citation_*`),
  Dublin Core (`DC.*`), OpenGraph (`og:*`) e blocos JSON-LD da página,
  como o translator *Embedded Metadata* do conector oficial.
- **Detecção de translators** — consulta o Zotero (`/connector/detect`) para
  identificar a página e exibir o translator na notificação.
- **Fallback para snapshot** — quando a página não tem metadados aproveitáveis,
  salva como snapshot (página web arquivada), como faz o conector oficial.
- **Notificações do Falkon** — confirmação de salvamento ou mensagens de erro
  claras, sem bloquear a navegação.

## Requisitos

- **Falkon** com suporte a plugins QML (qualquer build recente — o suporte a
  QML vem sempre ativado no Falkon);
- **Zotero desktop** instalado e **aberto** — o plugin conversa com o servidor
  local do Zotero em `http://127.0.0.1:23119/connector/`.

## Instalação rápida

1. Baixe o pacote da [última release](https://github.com/DistintiveLab/Falkonero/releases/latest)
   e extraia;
2. Rode o instalador:

```bash
./install.sh
```

3. No Falkon: **Preferências → Extensões** → ative **Zotero Saver** e reinicie
   o navegador.

Para instruções completas (instalação via git, cópia manual, ativação por
perfil), veja a página [Instalação](instalacao.md).

## Código-fonte

O projeto está no GitHub: [DistintiveLab/Falkonero](https://github.com/DistintiveLab/Falkonero).
