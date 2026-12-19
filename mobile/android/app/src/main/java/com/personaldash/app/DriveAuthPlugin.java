package com.personaldash.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;

import java.security.MessageDigest;
import java.util.Collections;

/**
 * Phase 0 plugin: asks Google Play services for a Drive access token (scope drive.file), natively.
 * - authorize({interactive:true})  : may show Google's consent sheet the first time.
 * - authorize({interactive:false}) : never shows UI; returns status "needs_ui" if consent is missing.
 * - info()                         : package name, signing SHA-1 and Play services status, for debugging the OAuth setup.
 * The access token is handed to JavaScript, which talks to the Drive REST API exactly like the web version does.
 */
@CapacitorPlugin(name = "DriveAuth")
public class DriveAuthPlugin extends Plugin {
    private static final String DRIVE_FILE = "https://www.googleapis.com/auth/drive.file";
    private static final int REQ_AUTH = 9461;
    private PluginCall pendingCall;

    // Result of Google's consent screen (the classic request-code route, which works with every Capacitor version).
    @Override
    protected void handleOnActivityResult(int requestCode, int resultCode, Intent data) {
        super.handleOnActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_AUTH) return;
        PluginCall call = pendingCall;
        pendingCall = null;
        if (call == null) return;
        if (resultCode != Activity.RESULT_OK || data == null) {
            call.reject("Authorization was cancelled or not granted (result code " + resultCode + ")");
            return;
        }
        try {
            AuthorizationResult r = Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(data);
            resolveOk(call, r);
        } catch (ApiException e) {
            call.reject(describe(e));
        }
    }

    @PluginMethod
    public void authorize(PluginCall call) {
        final boolean interactive = !Boolean.FALSE.equals(call.getBoolean("interactive", true));
        AuthorizationRequest request = AuthorizationRequest.builder()
                .setRequestedScopes(Collections.singletonList(new Scope(DRIVE_FILE)))
                .build();
        Identity.getAuthorizationClient(getActivity()).authorize(request)
                .addOnSuccessListener(r -> {
                    if (r.hasResolution()) {
                        if (!interactive) {
                            JSObject o = new JSObject();
                            o.put("status", "needs_ui");
                            call.resolve(o);
                            return;
                        }
                        if (pendingCall != null) { call.reject("Another authorization is already open"); return; }
                        pendingCall = call;
                        try {
                            getActivity().startIntentSenderForResult(r.getPendingIntent().getIntentSender(), REQ_AUTH, null, 0, 0, 0);
                        } catch (Exception e) {
                            pendingCall = null;
                            call.reject("Could not open Google's consent screen: " + e.getMessage());
                        }
                    } else {
                        resolveOk(call, r);
                    }
                })
                .addOnFailureListener(e -> call.reject(describe(e)));
    }

    @PluginMethod
    public void info(PluginCall call) {
        JSObject o = new JSObject();
        String pkg = getContext().getPackageName();
        o.put("package", pkg);
        o.put("sdk", Build.VERSION.SDK_INT);
        o.put("device", Build.MANUFACTURER + " " + Build.MODEL);
        try {
            int gms = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(getContext());
            o.put("playServices", gms == ConnectionResult.SUCCESS ? "available" : "NOT available (code " + gms + ")");
        } catch (Exception e) {
            o.put("playServices", "unknown: " + e.getMessage());
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            Signature[] sigs;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                sigs = pi.signingInfo.getApkContentsSigners();
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo pi = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                sigs = pi.signatures;
            }
            o.put("sha1", hex(MessageDigest.getInstance("SHA-1").digest(sigs[0].toByteArray())));
        } catch (Exception e) {
            o.put("sha1", "unavailable: " + e.getMessage());
        }
        call.resolve(o);
    }

    private void resolveOk(PluginCall call, AuthorizationResult r) {
        String token = r.getAccessToken();
        if (token == null) { call.reject("Google returned no access token"); return; }
        JSObject o = new JSObject();
        o.put("status", "ok");
        o.put("accessToken", token);
        JSArray scopes = new JSArray();
        for (String s : r.getGrantedScopes()) scopes.put(s);
        o.put("scopes", scopes);
        call.resolve(o);
    }

    private static String describe(Exception e) {
        if (e instanceof ApiException) {
            int c = ((ApiException) e).getStatusCode();
            String hint = c == 10 ? " (DEVELOPER_ERROR: the package name or signing SHA-1 does not match the Android OAuth client in Google Cloud)"
                    : c == 7 ? " (network error)" : c == 12500 ? " (sign-in failed)" : c == 16 ? " (cancelled)" : "";
            return "Google error " + c + hint + ": " + e.getMessage();
        }
        return e.getClass().getSimpleName() + ": " + e.getMessage();
    }

    private static String hex(byte[] b) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < b.length; i++) { if (i > 0) sb.append(':'); sb.append(String.format("%02X", b[i])); }
        return sb.toString();
    }
}
