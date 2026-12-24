package c;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;

/* The request to the relative, as WhatsApp would receive it. */
public class Link extends Activity {
    @Override protected void onCreate(Bundle b) { super.onCreate(b); Log.i("TESTCHAT", "to " + getIntent().getDataString()); finish(); }
}
