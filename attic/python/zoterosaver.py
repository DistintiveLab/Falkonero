import json
import os
import threading

import Falkon
from PySide6 import QtCore, QtGui, QtWidgets

from . import mapping, zotero_client

_PLUGIN_DIR = os.path.dirname(os.path.abspath(__file__))
_EXTRACT_JS_PATH = os.path.join(_PLUGIN_DIR, "extract.js")
_ICON_PATH = os.path.join(_PLUGIN_DIR, "icon.svg")

with open(_EXTRACT_JS_PATH, "r", encoding="utf-8") as _f:
    _EXTRACT_JS = _f.read()

_SKIPPED_SCHEMES = ("about:", "chrome:", "chrome-error:", "devtools:", "view-source:")


class SaveButton(Falkon.AbstractButtonInterface):
    def __init__(self, window, plugin):
        super().__init__()
        self._window = window
        self._plugin = plugin
        icon = QtGui.QIcon(_ICON_PATH)
        if icon.isNull():
            icon = QtGui.QIcon.fromTheme("document-save")
        self.setIcon(icon)
        self.setToolTip("Salvar no Zotero")
        self.clicked.connect(self._on_clicked)

    def id(self):
        return "zoterosaver-save"

    def name(self):
        return "Salvar no Zotero"

    def _on_clicked(self):
        self._plugin.save_current_page(self._window)


class ZoteroSaverPlugin(Falkon.PluginInterface, QtCore.QObject):
    saveFinished = QtCore.Signal(bool, str, object)

    def __init__(self):
        super().__init__()
        self._buttons = {}
        self.saveFinished.connect(self._on_save_finished)

    def init(self, state, settingsPath):
        app = Falkon.MainApplication.instance()
        app.plugins().mainWindowCreated.connect(self._on_main_window_created)
        if state == Falkon.PluginInterface.LateInitState:
            for window in app.windows():
                self._on_main_window_created(window)

    def unload(self):
        app = Falkon.MainApplication.instance()
        try:
            app.plugins().mainWindowCreated.disconnect(self._on_main_window_created)
        except RuntimeError:
            pass
        for window, button in list(self._buttons.items()):
            try:
                window.navigationBar().removeToolButton(button)
            except RuntimeError:
                pass
        self._buttons.clear()

    def testPlugin(self):
        return True

    def _on_main_window_created(self, window):
        if window in self._buttons:
            return
        button = SaveButton(window, self)
        window.navigationBar().addToolButton(button)
        self._buttons[window] = button
        window.destroyed.connect(lambda *args, w=window: self._buttons.pop(w, None))

    def save_current_page(self, window):
        try:
            web_view = window.tabWidget().currentTab().webView()
        except (AttributeError, RuntimeError):
            return

        url = web_view.url().toString()
        if not url or url.startswith(_SKIPPED_SCHEMES):
            QtWidgets.QMessageBox.warning(
                window,
                "Zotero Saver",
                "Esta página não pode ser salva no Zotero.",
            )
            return

        try:
            raw = web_view.page().execJavaScript(
                _EXTRACT_JS, Falkon.WebPage.SafeJsWorld, 5000
            )
        except (AttributeError, RuntimeError):
            QtWidgets.QMessageBox.warning(
                window,
                "Zotero Saver",
                "Não foi possível extrair os dados desta página.",
            )
            return

        extraction = None
        if isinstance(raw, str) and raw:
            try:
                extraction = json.loads(raw)
            except ValueError:
                extraction = None
        if not isinstance(extraction, dict):
            extraction = {"url": url, "documentTitle": web_view.title()}
        extraction.setdefault("url", url)

        try:
            zotero_client.ping()
        except zotero_client.ZoteroUnavailableError:
            QtWidgets.QMessageBox.warning(
                window,
                "Zotero Saver",
                "O Zotero não está respondendo.\n\n"
                "Abra o Zotero desktop e tente novamente.",
            )
            return
        except zotero_client.ZoteroError as exc:
            QtWidgets.QMessageBox.warning(window, "Zotero Saver", str(exc))
            return

        payload = mapping.build_payload(extraction)
        thread = threading.Thread(
            target=self._save_worker, args=(payload, window), daemon=True
        )
        thread.start()

    def _save_worker(self, payload, window):
        try:
            status = zotero_client.save_items(
                payload["items"], payload["uri"], payload["sessionID"]
            )
            if status in (200, 201):
                self.saveFinished.emit(True, "", window)
            else:
                self.saveFinished.emit(
                    False, "Resposta inesperada do Zotero (HTTP %s)." % status, window
                )
        except zotero_client.ZoteroUnavailableError:
            self.saveFinished.emit(
                False,
                "A conexão com o Zotero foi perdida.\n\n"
                "Verifique se o Zotero desktop ainda está aberto.",
                window,
            )
        except zotero_client.ZoteroError as exc:
            self.saveFinished.emit(False, "Erro ao salvar no Zotero:\n%s" % exc, window)
        except Exception as exc:
            self.saveFinished.emit(False, "Erro inesperado: %s" % exc, window)

    def _on_save_finished(self, success, message, window):
        try:
            valid_window = window if window and window.isVisible() else None
        except RuntimeError:
            valid_window = None
        if success:
            QtWidgets.QMessageBox.information(
                valid_window, "Zotero Saver", "Item salvo no Zotero!"
            )
        else:
            QtWidgets.QMessageBox.warning(valid_window, "Zotero Saver", message)
