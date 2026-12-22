import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class AlexLight extends Extension {
    enable() {
        Main.wm.addKeybinding('toggle', this.getSettings(),
            Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => this._open());
    }

    disable() {
        Main.wm.removeKeybinding('toggle');
        this._close();
    }

    _open() {
        if (this._box)
            return;
        this._box = new St.BoxLayout({style_class: 'al-box', orientation: Clutter.Orientation.VERTICAL, width: 620});
        this._entry = new St.Entry({style_class: 'al-entry', hint_text: 'Search'});
        this._list = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
        this._box.add_child(this._entry);
        this._box.add_child(this._list);
        const back = new St.Widget({reactive: true});
        back.set_position(0, 0);
        back.set_size(global.stage.width, global.stage.height);
        back.add_child(this._box);
        back.connect('button-press-event', (_a, event) => {
            if (!this._box.contains(global.stage.get_event_actor(event)))
                this._close();
            return Clutter.EVENT_STOP;
        });
        this._back = back;
        Main.layoutManager.uiGroup.add_child(back);

        const m = Main.layoutManager.primaryMonitor;
        this._box.set_position(m.x + Math.floor((m.width - 620) / 2), m.y + Math.floor(m.height * 0.22));

        this._grab = Main.pushModal(back);
        back.opacity = 0;
        back.ease({opacity: 255, duration: 140, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        this._entry.grab_key_focus();
        this._entry.clutter_text.connect('text-changed', () => this._search());
        this._entry.clutter_text.connect('key-press-event', (_a, event) => this._onKey(event));
        this._results = [];
        this._ids = '';
    }

    _search() {
        const q = this._entry.get_text().trim().toLowerCase();
        this._results = !q ? [] : Shell.AppSystem.get_default().get_installed()
            .filter(a => a.should_show() && a.get_name().toLowerCase().includes(q))
            .sort((a, b) => b.get_name().toLowerCase().startsWith(q) - a.get_name().toLowerCase().startsWith(q))
            .slice(0, 6);
        const ids = this._results.map(a => a.get_id()).join();
        if (ids === this._ids)
            return;
        this._ids = ids;
        this._selected = 0;
        this._draw();
    }

    _draw() {
        this._list.destroy_all_children();
        this._results.forEach((app, i) => {
            const row = new St.BoxLayout({style_class: i === this._selected ? 'al-row al-selected' : 'al-row'});
            row.add_child(new St.Icon({gicon: app.get_icon(), icon_size: 32}));
            row.add_child(new St.Label({text: app.get_name(), y_align: Clutter.ActorAlign.CENTER}));
            this._list.add_child(row);
        });
    }

    _onKey(event) {
        const key = event.get_key_symbol();
        const n = this._results.length;
        if (key === Clutter.KEY_Escape) {
            this._close();
        } else if (key === Clutter.KEY_Down && n) {
            this._selected = (this._selected + 1) % n;
            this._draw();
        } else if (key === Clutter.KEY_Up && n) {
            this._selected = (this._selected - 1 + n) % n;
            this._draw();
        } else if ((key === Clutter.KEY_Return || key === Clutter.KEY_KP_Enter) && n) {
            const app = this._results[this._selected];
            this._close();
            app.launch([], global.create_app_launch_context(0, -1));
        } else {
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    _close() {
        if (!this._box)
            return;
        Main.popModal(this._grab);
        const back = this._back;
        back.reactive = false;
        this._back = this._box = this._entry = this._list = this._grab = null;
        back.ease({opacity: 0, duration: 110, mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: () => back.destroy()});
    }
}
