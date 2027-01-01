import { Capacitor, registerPlugin } from '@capacitor/core';

const PhoneUsage = registerPlugin('PhoneUsage');

export function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function hasUsagePermission() {
  if (!isNativeAndroid()) return false;
  const res = await PhoneUsage.hasUsagePermission();
  return Boolean(res?.granted);
}

export async function requestUsagePermission() {
  if (!isNativeAndroid()) return;
  await PhoneUsage.requestUsagePermission();
}

export async function openAppInfo() {
  if (!isNativeAndroid()) return;
  await PhoneUsage.openAppInfo();
}

export async function getInstalledApps() {
  if (!isNativeAndroid()) return { apps: [], count: 0 };
  return await PhoneUsage.getInstalledApps();
}

export async function getTodayHourlyUsage() {
  if (!isNativeAndroid()) return { granted: false, items: [] };
  return await PhoneUsage.getTodayHourlyUsage();
}

export async function startNativeVoice(lang = 'en-IN') {
  if (!isNativeAndroid()) return '';
  const res = await PhoneUsage.startVoiceRecognition({ lang });
  return res?.text || '';
}

export async function getNativeAppVersion() {
  if (!isNativeAndroid()) return null;
  try {
    return await PhoneUsage.getAppVersion();
  } catch {
    return null;
  }
}
