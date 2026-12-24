package t;

import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;

/* The UPI app, opened from its icon: a payment typed inside another app, which a payment link check never sees. */
public class Home extends Activity {
    @Override protected void onCreate(Bundle b) { super.onCreate(b); TextView v = new TextView(this); v.setPadding(80, 600, 80, 80); v.setTextSize(28); v.setText("TestUPI home. Pay anyone"); setContentView(v); }
}
