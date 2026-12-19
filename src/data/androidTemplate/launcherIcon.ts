// Adaptive launcher icon XML resources (API 31+ / Material You monochrome for Android 13+)

function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const cr = Math.min(r, w / 2, h / 2);
  const f = (n: number) => Number(n.toFixed(2)).toString();
  return `M${f(x + cr)},${f(y)}h${f(w - cr * 2)}a${f(cr)},${f(cr)},0,0,1,${f(cr)},${f(cr)}v${f(h - cr * 2)}a${f(cr)},${f(cr)},0,0,1,${f(-cr)},${f(cr)}h${f(-(w - cr * 2))}a${f(cr)},${f(cr)},0,0,1,${f(-cr)},${f(-cr)}v${f(-(h - cr * 2))}a${f(cr)},${f(cr)},0,0,1,${f(cr)},${f(-cr)}z`;
}

const PILL = roundedRectPath(46.5, 32.5, 15.0, 5.6, 2.8);

const ROW1_LEFT = roundedRectPath(33.0, 41.5, 11.6, 11.5, 3.0);
const ROW1_LEFT_LIP = roundedRectPath(33.0, 42.7, 11.6, 11.5, 3.0);
const ROW1_LEFT_RIM = roundedRectPath(35.6, 42.2, 6.4, 1.0, 0.5);

const ROW1_MID = roundedRectPath(48.2, 41.5, 11.6, 11.5, 3.0);
const ROW1_MID_LIP = roundedRectPath(48.2, 42.7, 11.6, 11.5, 3.0);
const ROW1_MID_RIM = roundedRectPath(50.8, 42.2, 6.4, 1.0, 0.5);

const ROW1_RIGHT = roundedRectPath(63.4, 41.5, 11.6, 11.5, 3.0);
const ROW1_RIGHT_LIP = roundedRectPath(63.4, 42.7, 11.6, 11.5, 3.0);
const ROW1_RIGHT_RIM = roundedRectPath(66.0, 42.2, 6.4, 1.0, 0.5);

const FRET_TOP = roundedRectPath(33.0, 55.8, 42.0, 1.8, 0.9);

const ROW2_LEFT = roundedRectPath(33.0, 60.4, 9.2, 11.5, 3.0);
const ROW2_LEFT_LIP = roundedRectPath(33.0, 61.6, 9.2, 11.5, 3.0);
const ROW2_LEFT_RIM = roundedRectPath(35.2, 61.1, 4.8, 1.0, 0.5);

const SPACEBAR = roundedRectPath(45.4, 60.4, 17.2, 11.5, 3.0);
const SPACEBAR_LIP = roundedRectPath(45.4, 61.6, 17.2, 11.5, 3.0);
const SPACEBAR_RIM = roundedRectPath(48.4, 61.1, 11.2, 1.0, 0.5);

const ROW2_RIGHT = roundedRectPath(65.8, 60.4, 9.2, 11.5, 3.0);
const ROW2_RIGHT_LIP = roundedRectPath(65.8, 61.6, 9.2, 11.5, 3.0);
const ROW2_RIGHT_RIM = roundedRectPath(68.0, 61.1, 4.8, 1.0, 0.5);

const FRET_BOTTOM = roundedRectPath(33.0, 74.6, 42.0, 1.8, 0.9);

export const IC_LAUNCHER_ADAPTIVE_XML = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`;

export const IC_LAUNCHER_BACKGROUND_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="linear"
                android:startX="0"
                android:startY="0"
                android:endX="108"
                android:endY="108">
                <item android:color="#FF1A1E24" android:offset="0" />
                <item android:color="#FF101215" android:offset="0.65" />
                <item android:color="#FF0B0D0F" android:offset="1" />
            </gradient>
        </aapt:attr>
    </path>
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="radial"
                android:centerX="54"
                android:centerY="42"
                android:gradientRadius="46">
                <item android:color="#552A5442" android:offset="0" />
                <item android:color="#00101215" android:offset="1" />
            </gradient>
        </aapt:attr>
    </path>
</vector>
`;

export const IC_LAUNCHER_FOREGROUND_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">

    <!-- Floating swipe-up prediction pill -->
    <path
        android:fillColor="#FF86D6AD"
        android:pathData="${PILL}" />

    <!-- Subtle tactile keycap base shadows -->
    <path android:fillColor="#FF07090B" android:pathData="${ROW1_LEFT_LIP}" />
    <path android:fillColor="#FF07090B" android:pathData="${ROW1_MID_LIP}" />
    <path android:fillColor="#FF07090B" android:pathData="${ROW1_RIGHT_LIP}" />
    <path android:fillColor="#FF07090B" android:pathData="${ROW2_LEFT_LIP}" />
    <path android:fillColor="#FF488A6B" android:pathData="${SPACEBAR_LIP}" />
    <path android:fillColor="#FF07090B" android:pathData="${ROW2_RIGHT_LIP}" />

    <!-- Row 1 sculpted BlackBerry keys -->
    <path android:fillColor="#FF262C34" android:pathData="${ROW1_LEFT}" />
    <path android:fillColor="#FF3E4856" android:pathData="${ROW1_LEFT_RIM}" />

    <path android:fillColor="#FF2B3B35" android:pathData="${ROW1_MID}" />
    <path android:fillColor="#FF6BC097" android:pathData="${ROW1_MID_RIM}" />

    <path android:fillColor="#FF262C34" android:pathData="${ROW1_RIGHT}" />
    <path android:fillColor="#FF3E4856" android:pathData="${ROW1_RIGHT_RIM}" />

    <!-- Upper metallic fret divider -->
    <path android:fillColor="#FF6C7887" android:pathData="${FRET_TOP}" />

    <!-- Row 2 sculpted keys + sage spacebar -->
    <path android:fillColor="#FF22272E" android:pathData="${ROW2_LEFT}" />
    <path android:fillColor="#FF38414E" android:pathData="${ROW2_LEFT_RIM}" />

    <path android:fillColor="#FF86D6AD" android:pathData="${SPACEBAR}" />
    <path android:fillColor="#FFC0F0D7" android:pathData="${SPACEBAR_RIM}" />

    <path android:fillColor="#FF22272E" android:pathData="${ROW2_RIGHT}" />
    <path android:fillColor="#FF38414E" android:pathData="${ROW2_RIGHT_RIM}" />

    <!-- Lower metallic fret divider -->
    <path android:fillColor="#FF596472" android:pathData="${FRET_BOTTOM}" />
</vector>
`;

export const IC_LAUNCHER_MONOCHROME_XML = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:fillColor="#FFFFFFFF" android:pathData="${PILL}" />
    <path android:fillColor="#FFFFFFFF" android:pathData="${ROW1_LEFT}" />
    <path android:fillColor="#FFFFFFFF" android:pathData="${ROW1_MID}" />
    <path android:fillColor="#FFFFFFFF" android:pathData="${ROW1_RIGHT}" />
    <path android:fillColor="#FFFFFFFF" android:pathData="${FRET_TOP}" />
    <path android:fillColor="#FFFFFFFF" android:pathData="${ROW2_LEFT}" />
    <path android:fillColor="#FFFFFFFF" android:pathData="${SPACEBAR}" />
    <path android:fillColor="#FFFFFFFF" android:pathData="${ROW2_RIGHT}" />
    <path android:fillColor="#FFFFFFFF" android:pathData="${FRET_BOTTOM}" />
</vector>
`;
