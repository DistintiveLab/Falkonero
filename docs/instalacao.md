# Instalação

## Requisitos

- Falkon com suporte a plugins QML (padrão em todas as builds atuais,
  incluindo o pacote do Debian/Ubuntu e o Flatpak do Flathub);
- Zotero desktop instalado (só precisa estar aberto na hora de salvar).

## Opção 1 — pacote da release

1. Baixe o `.zip` ou `.tar.gz` da
   [última release](https://github.com/DistintiveLab/Falkonero/releases/latest);
2. Extraia em um diretório qualquer;
3. Dentro do diretório extraído, rode:

```bash
./install.sh
```

O script copia o diretório `zoterosaver/` para
`~/.local/share/falkon/plugins/`, removendo antes qualquer versão anterior
do plugin (inclusive a antiga versão em Python).

## Opção 2 — via git

```bash
git clone https://github.com/DistintiveLab/Falkonero.git
cd Falkonero
./install.sh
```

## Opção 3 — cópia manual

Se preferir não usar o script, basta copiar o diretório do plugin:

```bash
mkdir -p ~/.local/share/falkon/plugins
cp -r zoterosaver ~/.local/share/falkon/plugins/
```

O diretório `zoterosaver/` deve conter `metadata.desktop` e `main.qml` —
o Falkon só reconhece o plugin se ambos estiverem presentes.

## Ativando o plugin

1. Abra o Falkon;
2. Vá em **Preferências → Extensões**;
3. Marque **Zotero Saver** na lista;
4. **Reinicie o Falkon** — o botão "Salvar no Zotero" aparece na barra de
   navegação.

## Perfis e ativação por arquivo de configuração

O Falkon guarda os plugins ativados por perfil no `settings.ini`
(normalmente em `~/.config/falkon/settings.ini`). Plugins QML são listados
com o prefixo `qml:` na chave `AllowedPlugins`:

```ini
[Plugins]
AllowedPlugins=qml:zoterosaver
```

Isso é útil para ativar o plugin automaticamente em um perfil novo ou via
scripts de provisionamento. Se você usa múltiplos perfis do Falkon, repita a
ativação em cada um.

!!! note "Flatpak"
    No Flatpak, o diretório de dados do Falkon fica em
    `~/.var/app/org.kde.falkon/data/falkon/plugins/` e o `settings.ini` em
    `~/.var/app/org.kde.falkon/config/falkon/settings.ini`. Copie o plugin
    para lá (ou ajuste o `install.sh` com `TARGET_DIR` correspondente).
