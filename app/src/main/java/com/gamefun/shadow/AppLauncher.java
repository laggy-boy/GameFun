package com.gamefun.shadow;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.webkit.WebResourceResponse;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/** Only exported launcher activities on this profile. The catalog stays in memory. */
final class AppLauncher {
    private final Activity owner;
    private final PackageManager packages;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile Map<String, ActivityInfo> catalog = new HashMap<>();

    AppLauncher(Activity owner) {
        this.owner = owner;
        packages = owner.getPackageManager();
    }

    private Intent launcherIntent() {
        return new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
    }

    void refresh(Consumer<String> result) {
        worker.submit(() -> {
            Map<String, ActivityInfo> found = new HashMap<>();
            JSONArray rows = new JSONArray();
            try {
                for (ResolveInfo match : packages.queryIntentActivities(launcherIntent(), 0)) {
                    ActivityInfo info = match.activityInfo;
                    if (info == null || !info.exported || !info.enabled ||
                        owner.getPackageName().equals(info.packageName)) continue;
                    String key = new ComponentName(info.packageName, info.name).flattenToString();
                    if (found.containsKey(key)) continue;
                    String label;
                    try { label = match.loadLabel(packages).toString().trim(); }
                    catch (RuntimeException e) { label = info.packageName; }
                    if (label.isEmpty()) label = info.packageName;
                    found.put(key, info);
                    rows.put(new JSONObject().put("id",key).put("name",label.substring(0, Math.min(120,label.length()))));
                }
                catalog = found;
                result.accept(rows.toString());
            } catch (Exception e) { result.accept("null"); }
        });
    }

    // Called on WebView's request thread, only for icons the page actually displays.
    WebResourceResponse icon(String id) {
        ActivityInfo info = catalog.get(id);
        if (info == null) return null;
        try {
            Drawable icon = info.loadIcon(packages).mutate();
            Bitmap image = Bitmap.createBitmap(108,108,Bitmap.Config.ARGB_8888);
            icon.setBounds(0,0,image.getWidth(),image.getHeight());
            icon.draw(new Canvas(image));
            ByteArrayOutputStream data = new ByteArrayOutputStream();
            image.compress(Bitmap.CompressFormat.PNG,100,data);
            image.recycle();
            return new WebResourceResponse("image/png", null, new ByteArrayInputStream(data.toByteArray()));
        } catch (RuntimeException e) { return null; }
    }

    boolean open(String id) {
        ActivityInfo info = catalog.get(id);
        if (info == null) return false;
        ComponentName component = new ComponentName(info.packageName,info.name);
        try {
            // Verify the shortcut is still a launcher entry after an update or uninstall.
            for (ResolveInfo match : packages.queryIntentActivities(launcherIntent().setPackage(info.packageName),0)) {
                ActivityInfo current = match.activityInfo;
                if (current != null && current.exported && current.enabled && current.name.equals(info.name)) {
                    owner.startActivity(Intent.makeMainActivity(component)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED));
                    return true;
                }
            }
        } catch (RuntimeException ignored) { }
        return false;
    }

    void close() { worker.shutdownNow(); }
}
