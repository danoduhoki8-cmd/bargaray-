import os
import re
import xml.etree.ElementTree as ET

MANIFEST_PATH = "android/app/src/main/AndroidManifest.xml"
GRADLE_PATH = "android/app/build.gradle"

ANDROID_NS = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ANDROID_NS)

if os.path.exists(MANIFEST_PATH):
    tree = ET.parse(MANIFEST_PATH)
    root = tree.getroot()

    needed_permissions = [
        "android.permission.INTERNET",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
        "android.permission.WAKE_LOCK",
    ]
    existing_perms = {
        el.get(f"{{{ANDROID_NS}}}name")
        for el in root.findall("uses-permission")
    }
    for perm in needed_permissions:
        if perm not in existing_perms:
            el = ET.Element("uses-permission")
            el.set(f"{{{ANDROID_NS}}}name", perm)
            root.insert(0, el)

    app_el = root.find("application")
    if app_el is not None:
        existing_services = {
            el.get(f"{{{ANDROID_NS}}}name")
            for el in app_el.findall("service")
        }
        service_name = ".MediaPlaybackService"
        if service_name not in existing_services:
            svc = ET.SubElement(app_el, "service")
            svc.set(f"{{{ANDROID_NS}}}name", service_name)
            svc.set(f"{{{ANDROID_NS}}}exported", "false")
            svc.set(f"{{{ANDROID_NS}}}foregroundServiceType", "mediaPlayback")

        # Keep singleTop launchMode so tapping notification returns to the running app cleanly
        for act in app_el.findall("activity"):
            if act.get(f"{{{ANDROID_NS}}}name") in (".MainActivity", "com.bargaray.app.MainActivity"):
                act.set(f"{{{ANDROID_NS}}}launchMode", "singleTop")

    tree.write(MANIFEST_PATH, encoding="utf-8", xml_declaration=True)
    print("Patched AndroidManifest.xml successfully.")

if os.path.exists(GRADLE_PATH):
    with open(GRADLE_PATH, "r", encoding="utf-8") as f:
        content = f.read()

    dep_line = "    implementation 'com.google.android.gms:play-services-auth:21.2.0'"
    if "play-services-auth" not in content:
        match = re.search(r"(dependencies\s*\{)", content)
        if match:
            insert_pos = match.end()
            content = content[:insert_pos] + "\n" + dep_line + content[insert_pos:]
            with open(GRADLE_PATH, "w", encoding="utf-8") as f:
                f.write(content)
            print("Added play-services-auth dependency to app/build.gradle.")
        else:
            raise RuntimeError("Could not find dependencies block in android/app/build.gradle")
