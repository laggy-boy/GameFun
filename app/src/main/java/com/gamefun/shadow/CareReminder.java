package com.gamefun.shadow;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONObject;

public class CareReminder extends BroadcastReceiver {
    private static final String CARE = "com.gamefun.shadow.CARE";
    static synchronized void schedule(Context context) {
        SharedPreferences prefs = context.getSharedPreferences("gamefun", Context.MODE_PRIVATE);
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent alarm = PendingIntent.getBroadcast(context, 9, new Intent(context, CareReminder.class).setAction(CARE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            JSONObject state = new JSONObject(prefs.getString("state", "{}"));
            if (!state.optBoolean("reminders") || state.optBoolean("dead")) {
                alarms.cancel(alarm); prefs.edit().putLong("scheduledCare", 0).apply(); return;
            }
            long due = state.optLong("deadline");
            if (due > 0) due -= 2 * 3600000L;
            else due = state.optLong("nextHunger", System.currentTimeMillis() + 3600000L);
            due = Math.max(due, prefs.getLong("lastReminder", 0) + 3600000L);
            due = Math.max(due, System.currentTimeMillis() + 60000L);
            long prior = prefs.getLong("scheduledCare", 0);
            if (prior > System.currentTimeMillis() && Math.abs(prior - due) < 30000L) return;
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, due, alarm);
            prefs.edit().putLong("scheduledCare", due).apply();
        } catch (Exception ignored) { }
    }
    @Override public void onReceive(Context context, Intent intent) {
        if (!CARE.equals(intent.getAction())) {
            context.getSharedPreferences("gamefun", Context.MODE_PRIVATE).edit().putLong("scheduledCare", 0).apply();
            schedule(context); return;
        }
        SharedPreferences prefs = context.getSharedPreferences("gamefun", Context.MODE_PRIVATE);
        try {
            JSONObject state = new JSONObject(prefs.getString("state", "{}"));
            if (!state.optBoolean("reminders") || state.optBoolean("dead")) return;
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            manager.createNotificationChannel(new NotificationChannel("care", "Shadow care reminders", NotificationManager.IMPORTANCE_DEFAULT));
            PendingIntent open = PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            manager.notify(8, new Notification.Builder(context, "care").setSmallIcon(com.gamefun.shadow.R.drawable.ic_notification)
                .setContentTitle("Shadow is thinking of you")
                .setContentText("Check the food bowl and spend a little time together.")
                .setContentIntent(open).setAutoCancel(true).build());
        } catch (Exception ignored) { }
        prefs.edit().putLong("lastReminder", System.currentTimeMillis()).putLong("scheduledCare", 0).apply();
        schedule(context);
    }
}
