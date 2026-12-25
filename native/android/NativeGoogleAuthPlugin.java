package com.bargaray.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;
import java.security.MessageDigest;

@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {

    private String getAppSha1() {
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            Signature[] signatures;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                signatures = info.signingInfo.getApkContentsSigners();
            } else {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                signatures = info.signatures;
            }
            if (signatures == null || signatures.length == 0) return "";
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] digest = md.digest(signatures[0].toByteArray());
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < digest.length; i++) {
                if (i > 0) sb.append(':');
                sb.append(String.format("%02X", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    @PluginMethod
    public void getAppIdentity(PluginCall call) {
        JSObject result = new JSObject();
        result.put("packageName", getContext().getPackageName());
        result.put("sha1", getAppSha1());
        call.resolve(result);
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        String serverClientId = call.getString("serverClientId", "");
        if (serverClientId == null || serverClientId.isEmpty()) {
            call.reject("MISSING_CLIENT_ID");
            return;
        }

        GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(serverClientId)
            .requestEmail()
            .build();

        GoogleSignInClient client = GoogleSignIn.getClient(getActivity(), gso);
        Intent signInIntent = client.getSignInIntent();
        startActivityForResult(call, signInIntent, "handleSignInResult");
    }

    @ActivityCallback
    private void handleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        try {
            Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(result.getData());
            GoogleSignInAccount account = task.getResult(ApiException.class);
            String idToken = account != null ? account.getIdToken() : null;
            if (idToken == null || idToken.isEmpty()) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("statusCode", "NO_ID_TOKEN");
                ret.put("sha1", getAppSha1());
                ret.put("packageName", getContext().getPackageName());
                call.resolve(ret);
                return;
            }
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("idToken", idToken);
            ret.put("email", account.getEmail());
            ret.put("displayName", account.getDisplayName());
            call.resolve(ret);
        } catch (ApiException e) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("statusCode", e.getStatusCode());
            ret.put("sha1", getAppSha1());
            ret.put("packageName", getContext().getPackageName());
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("statusCode", "ERROR");
            ret.put("message", e.getMessage());
            ret.put("sha1", getAppSha1());
            ret.put("packageName", getContext().getPackageName());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        try {
            String serverClientId = call.getString("serverClientId", "");
            GoogleSignInOptions.Builder builder = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN);
            if (serverClientId != null && !serverClientId.isEmpty()) {
                builder.requestIdToken(serverClientId);
            }
            GoogleSignInClient client = GoogleSignIn.getClient(getActivity(), builder.requestEmail().build());
            client.signOut().addOnCompleteListener(task -> call.resolve());
        } catch (Exception e) {
            call.resolve();
        }
    }
}
