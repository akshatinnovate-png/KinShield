package c;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.Person;
import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.service.notification.StatusBarNotification;
import android.util.Log;

/* What was typed into the reply button of a notification. Like the real app, it then shows the chat again with that answer at the end */
public class Said extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        Bundle b = RemoteInput.getResultsFromIntent(i); String who = i.getStringExtra("who"); CharSequence said = b == null ? "" : b.getCharSequence("r"); Log.i("TESTCHAT", "said to " + who + ": " + said);
        NotificationManager m = c.getSystemService(NotificationManager.class);
        for (StatusBarNotification s : m.getActiveNotifications()) if (s.getId() == who.hashCode())
            m.notify(s.getId(), Notification.Builder.recoverBuilder(c, s.getNotification()).setStyle(new Notification.MessagingStyle(new Person.Builder().setName("You").build())
                .addMessage(i.getStringExtra("text"), i.getLongExtra("at", 0), new Person.Builder().setName(who).build()).addMessage(said, System.currentTimeMillis(), (Person) null)).build());
    }
}
