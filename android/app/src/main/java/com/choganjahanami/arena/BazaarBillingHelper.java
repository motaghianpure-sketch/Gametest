package com.choganjahanami.arena;

import android.os.Bundle;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;

/**
 * Pure Android IBinder wrapper for Cafe Bazaar's standard IInAppBillingService v3 AIDL protocol.
 * Compatible with Android 5.0 (API 21) through Android 16 without external Maven repositories.
 */
public final class BazaarBillingHelper {
    private static final String DESCRIPTOR = "com.android.vending.billing.IInAppBillingService";
    private static final int TRANSACTION_isBillingSupported = IBinder.FIRST_CALL_TRANSACTION;
    private static final int TRANSACTION_getBuyIntent = IBinder.FIRST_CALL_TRANSACTION + 2;
    private static final int TRANSACTION_consumePurchase = IBinder.FIRST_CALL_TRANSACTION + 4;

    private final IBinder remote;

    public BazaarBillingHelper(IBinder remote) {
        this.remote = remote;
    }

    public int isBillingSupported(int apiVersion, String packageName, String type) throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(DESCRIPTOR);
            data.writeInt(apiVersion);
            data.writeString(packageName);
            data.writeString(type);
            remote.transact(TRANSACTION_isBillingSupported, data, reply, 0);
            reply.readException();
            return reply.readInt();
        } finally {
            reply.recycle();
            data.recycle();
        }
    }

    public Bundle getBuyIntent(int apiVersion, String packageName, String sku, String type, String developerPayload)
            throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(DESCRIPTOR);
            data.writeInt(apiVersion);
            data.writeString(packageName);
            data.writeString(sku);
            data.writeString(type);
            data.writeString(developerPayload);
            remote.transact(TRANSACTION_getBuyIntent, data, reply, 0);
            reply.readException();
            if (reply.readInt() != 0) {
                return Bundle.CREATOR.createFromParcel(reply);
            }
            return null;
        } finally {
            reply.recycle();
            data.recycle();
        }
    }

    public int consumePurchase(int apiVersion, String packageName, String purchaseToken) throws RemoteException {
        Parcel data = Parcel.obtain();
        Parcel reply = Parcel.obtain();
        try {
            data.writeInterfaceToken(DESCRIPTOR);
            data.writeInt(apiVersion);
            data.writeString(packageName);
            data.writeString(purchaseToken);
            remote.transact(TRANSACTION_consumePurchase, data, reply, 0);
            reply.readException();
            return reply.readInt();
        } finally {
            reply.recycle();
            data.recycle();
        }
    }
}
