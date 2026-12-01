import org.kde.falkon 1.0 as Falkon
import QtQuick 2.3
import "zotero.js" as Zotero

Falkon.PluginInterface {
    id: plugin

    property bool debugEnabled: true
    property string extractSource: ''
    // Separate, best-effort call: outerHTML can be MBs and the whole
    // execJavaScript call has a ~500ms timeout in Falkon, so it must not
    // be bundled with the metadata extraction. Truncated to ~3 MB.
    property string extractHtmlSource: '(function(){try{var h=document.documentElement?document.documentElement.outerHTML:"";var m=3000000;return h.length>m?h.substring(0,m):h;}catch(e){return "";}})()'
    property var skippedSchemes: ['about:', 'chrome:', 'chrome-error:', 'devtools:', 'view-source:']

    init: function(state, settingsPath) {
        plugin.extractSource = Falkon.FileUtils.readAllFileContents('extract.js')
        plugin.debug('extract.js carregado: ' + plugin.extractSource.length + ' caracteres')
        if (plugin.extractSource.length === 0) {
            console.warn('[ZoteroSaver] FALHA ao ler extract.js do diretório do plugin')
            plugin.notify(i18n('Zotero Saver'),
                i18n('Erro interno: não foi possível ler o script de extração. Reinstale o plugin.'))
        }
        plugin.debug('Zotero Saver carregado')
    }

    testPlugin: function() {
        return true
    }

    unload: function() {
        plugin.debug('Zotero Saver descarregado')
    }

    function debug(message) {
        if (plugin.debugEnabled) {
            console.log('[ZoteroSaver] ' + message)
        }
    }

    function notify(heading, message) {
        Falkon.Notifications.create({
            heading: heading,
            message: message,
            icon: 'icon.svg'
        })
    }

    function currentTab() {
        var win = Falkon.Windows.getCurrent()
        if (!win) {
            return null
        }
        var tabs = win.tabs
        for (var i = 0; i < tabs.length; ++i) {
            if (tabs[i].current) {
                return tabs[i]
            }
        }
        return null
    }

    function isSkippable(url) {
        for (var i = 0; i < plugin.skippedSchemes.length; ++i) {
            if (url.indexOf(plugin.skippedSchemes[i]) === 0) {
                return true
            }
        }
        return false
    }

    function errorMessage(err) {
        if (err && err.network) {
            return i18n('A conexão com o Zotero falhou. Verifique se o Zotero desktop está aberto.')
        }
        if (err && err.message) {
            return err.message
        }
        return i18n('Erro inesperado ao falar com o Zotero.')
    }

    // Step 1 (fast): metadata only — must finish well under the ~500ms
    // execJavaScript timeout. Step 2 (best effort): page HTML, used only
    // by the connector's detect endpoint; if it fails we go on without it.
    function extractPageData(tab) {
        var data = null
        var metaFailed = false

        var rawMeta = null
        try {
            rawMeta = tab.execJavaScript(plugin.extractSource)
        } catch (e) {
            plugin.debug('execJavaScript(metadata) lançou exceção: ' + e)
        }
        plugin.debug('exec(metadata): tipo=' + typeof rawMeta +
            (typeof rawMeta === 'string' ? ' tamanho=' + rawMeta.length : ''))
        if (typeof rawMeta === 'string' && rawMeta.length > 0) {
            try {
                data = JSON.parse(rawMeta)
            } catch (e) {
                plugin.debug('JSON.parse(metadata) falhou: ' + e)
            }
        }
        if (!data || typeof data !== 'object') {
            data = {}
            metaFailed = true
        }

        var rawHtml = null
        try {
            rawHtml = tab.execJavaScript(plugin.extractHtmlSource)
        } catch (e) {
            plugin.debug('execJavaScript(html) lançou exceção: ' + e)
        }
        if (typeof rawHtml === 'string' && rawHtml.length > 0) {
            data.html = rawHtml
            plugin.debug('exec(html): ' + rawHtml.length + ' caracteres')
        } else {
            data.html = ''
            plugin.debug('exec(html): sem resultado (tipo=' + typeof rawHtml + '), continuando sem html')
        }

        if (!data.url) {
            data.url = tab.url
        }
        if (!data.title && !data.documentTitle) {
            data.title = tab.title
        }
        data.extractionFailed = metaFailed

        var hw = data.highwire || {}
        var hwCount = 0
        for (var key in hw) {
            if (hw.hasOwnProperty(key)) {
                ++hwCount
            }
        }
        plugin.debug('metadados: highwire=' + hwCount + ' campos, dc=' +
            (data.dc ? 'sim' : 'não') + ', og=' + (data.og ? 'sim' : 'não') +
            ', jsonld.types=' + ((data.jsonld && data.jsonld.types) ? data.jsonld.types.join('|') : 'nenhum') +
            ', extração falhou=' + metaFailed)
        return data
    }

    function savePage() {
        var tab = plugin.currentTab()
        if (!tab) {
            plugin.notify(i18n('Zotero Saver'), i18n('Nenhuma aba ativa encontrada.'))
            return
        }
        var url = tab.url
        plugin.debug('savePage: url=' + url)
        if (!url || plugin.isSkippable(url)) {
            plugin.notify(i18n('Zotero Saver'), i18n('Esta página não pode ser salva no Zotero.'))
            return
        }
        var data = plugin.extractPageData(tab)

        Zotero.ping(function(pingError) {
            if (pingError) {
                plugin.debug('ping falhou: ' + JSON.stringify(pingError))
                plugin.notify(i18n('Zotero Saver'),
                    i18n('O Zotero não está respondendo. Abra o Zotero desktop e tente novamente.'))
                return
            }
            plugin.debug('ping ok')
            plugin.detectAndSave(data)
        })
    }

    function detectAndSave(data) {
        Zotero.detect(data.url, data.html || '', data.cookie || '', function(err, translators) {
            if (err) {
                plugin.debug('detect falhou: ' + plugin.errorMessage(err))
                plugin.notify(i18n('Zotero Saver'), plugin.errorMessage(err))
                return
            }
            var topLabel = (translators && translators.length && translators[0].label)
                ? translators[0].label : ''
            plugin.debug('detect: ' + (translators ? translators.length : 0) +
                ' translators' + (topLabel ? ', topo=' + topLabel : ''))

            var path = Zotero.decideSavePath(data, translators)
            plugin.debug('caminho de salvamento: ' + path)
            if (path === 'items') {
                plugin.saveWithItems(data, topLabel)
            } else {
                plugin.saveSnapshot(data)
            }
        })
    }

    function saveWithItems(data, translatorLabel) {
        var payload = Zotero.buildPayload(data)
        plugin.debug('saveItems: itemType=' + payload.items[0].itemType +
            ', title=' + payload.items[0].title)
        Zotero.saveItems(payload, function(err) {
            if (err) {
                plugin.debug('saveItems falhou: ' + plugin.errorMessage(err))
                plugin.notify(i18n('Zotero Saver'), plugin.errorMessage(err))
                return
            }
            if (translatorLabel) {
                plugin.notify(i18n('Zotero Saver'),
                    i18n('Item salvo no Zotero') + ' (translator: ' + translatorLabel + ')')
            } else {
                plugin.notify(i18n('Zotero Saver'), i18n('Item salvo no Zotero!'))
            }
        })
    }

    function saveSnapshot(data) {
        var payload = {
            sessionID: Zotero.randomId(16),
            url: data.url,
            title: data.title || data.documentTitle || '',
            referrer: data.referrer || ''
        }
        Zotero.saveSnapshot(payload, function(err) {
            if (err) {
                plugin.debug('saveSnapshot falhou: ' + plugin.errorMessage(err))
                plugin.notify(i18n('Zotero Saver'), plugin.errorMessage(err))
                return
            }
            if (data.extractionFailed) {
                plugin.notify(i18n('Zotero Saver'),
                    i18n('Página salva como snapshot (falha ao extrair metadados).'))
            } else {
                plugin.notify(i18n('Zotero Saver'), i18n('Página salva como snapshot no Zotero.'))
            }
        })
    }

    // Icon workaround for Falkon 25.04: QmlBrowserActionButton::setIcon()
    // silently drops the icon unless a popup component is set (the icon path
    // is resolved through the popup's creationContext). So we keep a dummy
    // 0x0 popup while assigning the icon in Component.onCompleted, then
    // clear it — clicks never show a popup window (Falkon then just logs a
    // harmless "No popup to show" warning on click).
    Falkon.BrowserAction {
        id: saveAction
        name: 'zoterosaver-save'
        identity: 'zoterosaver-save-id'
        title: i18n('Salvar no Zotero')
        toolTip: i18n('Salvar a página atual no Zotero')
        location: Falkon.BrowserAction.NavigationToolBar
        popup: Item { width: 0; height: 0 }
        onClicked: plugin.savePage()

        Component.onCompleted: {
            saveAction.icon = 'icon.svg'
            saveAction.popup = null
        }
    }
}
