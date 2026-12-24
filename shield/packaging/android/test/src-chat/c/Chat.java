package c;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Person;
import android.os.Bundle;

/* Stands in for WhatsApp: shows the kinds of notifications a chat app shows. do = msg | ring | call | hang | remote */
public class Chat extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        NotificationManager m = getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel("c", "Chats", NotificationManager.IMPORTANCE_DEFAULT));
        String what = getIntent().getStringExtra("do"), who = getIntent().getStringExtra("who"), text = getIntent().getStringExtra("text");
        Notification.Builder n = new Notification.Builder(this, "c").setSmallIcon(android.R.drawable.stat_notify_chat);
        if ("hang".equals(what)) m.cancel(1);
        else if ("call".equals(what)) m.notify(1, n.setCategory(Notification.CATEGORY_CALL).setOngoing(true).setContentTitle(who).setContentText("Ongoing video call")
            .setWhen(System.currentTimeMillis() - 60000L * getIntent().getIntExtra("mins", 0)).setUsesChronometer(true).setShowWhen(true).build());
        else if ("ring".equals(what)) m.notify(1, n.setCategory(Notification.CATEGORY_CALL).setOngoing(true).setContentTitle(who).setContentText("Incoming video call").build());
        else m.notify(who.hashCode(), n.setCategory(Notification.CATEGORY_MESSAGE).setStyle(new Notification.MessagingStyle(new Person.Builder().setName("You").build())
            .addMessage(text, System.currentTimeMillis(), new Person.Builder().setName(who).build())).build());
        finish();
    }
}
