package com.personaldash.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lets the web app talk to the home-screen widget:
 *  - saveSnapshot({json})  : store the numbers the widget shows and redraw it
 *  - takeOutbox()          : {json: "[...]"} expenses typed on the widget (NOT removed yet)
 *  - ackOutbox({json})     : remove the entries whose ids the app has saved ("[\"w-1\",...]")
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    @PluginMethod
    public void saveSnapshot(PluginCall call) {
        String json = call.getString("json");
        if (json == null) { call.reject("json is missing"); return; }
        WidgetStore.saveSnapshot(getContext(), json);
        WidgetStore.refreshWidgets(getContext());
        call.resolve();
    }

    @PluginMethod
    public void takeOutbox(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("json", WidgetStore.outbox(getContext()).toString());
        call.resolve(ret);
    }

    @PluginMethod
    public void ackOutbox(PluginCall call) {
        String json = call.getString("json");
        if (json == null) { call.reject("json is missing"); return; }
        WidgetStore.ack(getContext(), WidgetStore.idsFromJson(json));
        WidgetStore.refreshWidgets(getContext());
        call.resolve();
    }
}
