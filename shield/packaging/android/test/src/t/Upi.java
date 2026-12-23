package t;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;

/* Stands in for a real UPI app: writes down what it was asked to pay and says it worked. */
public class Upi extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Log.i("TESTUPI", "opened " + getIntent().getDataString());
        setResult(RESULT_OK, new Intent().putExtra("response", "Status=SUCCESS&txnRef=ORD991"));
        finish();
    }
}
