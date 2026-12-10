import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
} from "react-native";
import { useClerk } from "@clerk/expo";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import AuthViewWrapper from "@/components/AuthViewWrapper";

type AuthMode = "sign-in" | "sign-up" | "verify";

function WebAuthScreen() {
  const clerk = useClerk() as any;
  const router = useRouter();

  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const switchMode = (nextMode: "sign-in" | "sign-up") => {
    setMode(nextMode);
    setErrorMessage(null);
    setVerificationCode("");
  };

  const onSignInPress = async () => {
    if (!clerk?.client) return;
    if (!emailAddress.trim() || !password) {
      setErrorMessage("Please enter your email and password.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    try {
      const signInAttempt = await clerk.client.signIn.create({
        identifier: emailAddress.trim(),
        password,
      });

      if (signInAttempt.status === "complete") {
        await clerk.setActive({ session: signInAttempt.createdSessionId });
        router.replace("/(tabs)");
      } else {
        setErrorMessage(
          "Additional verification is required. Please check your email or finish sign-in.",
        );
      }
    } catch (err: any) {
      const msg =
        err?.errors?.[0]?.longMessage ||
        err?.errors?.[0]?.message ||
        err?.message ||
        "Invalid email or password.";
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const onSignUpPress = async () => {
    if (!clerk?.client) return;
    if (!firstName.trim() || !emailAddress.trim() || password.length < 8) {
      setErrorMessage(
        "Enter your first name, a valid email, and a password of at least 8 characters.",
      );
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    try {
      const signUpAttempt = await clerk.client.signUp.create({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        emailAddress: emailAddress.trim(),
        password,
      });

      if (signUpAttempt.status === "complete") {
        await clerk.setActive({ session: signUpAttempt.createdSessionId });
        router.replace("/(tabs)");
        return;
      }

      await clerk.client.signUp.prepareEmailAddressVerification({
        strategy: "email_code",
      });
      setMode("verify");
    } catch (err: any) {
      const msg =
        err?.errors?.[0]?.longMessage ||
        err?.errors?.[0]?.message ||
        err?.message ||
        "Could not create account.";
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const onVerifyPress = async () => {
    if (!clerk?.client) return;
    if (!verificationCode.trim()) {
      setErrorMessage("Enter the verification code sent to your email.");
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    try {
      const attempt = await clerk.client.signUp.attemptEmailAddressVerification({
        code: verificationCode.trim(),
      });

      if (attempt.status === "complete") {
        await clerk.setActive({ session: attempt.createdSessionId });
        router.replace("/(tabs)");
      } else {
        setErrorMessage("Verification incomplete. Please double check your code.");
      }
    } catch (err: any) {
      const msg =
        err?.errors?.[0]?.longMessage ||
        err?.errors?.[0]?.message ||
        err?.message ||
        "Invalid verification code.";
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-slate-50 dark:bg-slate-950"
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          alignItems: "center",
          padding: 24,
        }}
      >
        <View className="w-full max-w-md bg-white dark:bg-slate-900 p-7 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          {/* Brand Header */}
          <View className="items-center mb-6">
            <View className="w-14 h-14 rounded-2xl bg-indigo-600 items-center justify-center mb-3 shadow-sm">
              <Ionicons name="storefront-outline" size={28} color="#ffffff" />
            </View>
            <Text className="text-2xl font-black text-slate-900 dark:text-white text-center">
              Campus Market
            </Text>
            <Text className="text-sm text-slate-500 dark:text-slate-400 mt-1 text-center">
              Buy, sell & negotiate with fellow students
            </Text>
          </View>

          {/* Mode Tabs */}
          {mode !== "verify" && (
            <View className="flex-row bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl mb-6">
              <TouchableOpacity
                onPress={() => switchMode("sign-in")}
                className={`flex-1 py-2.5 rounded-xl items-center ${
                  mode === "sign-in"
                    ? "bg-white dark:bg-slate-900 shadow-sm"
                    : ""
                }`}
              >
                <Text
                  className={`font-bold text-sm ${
                    mode === "sign-in"
                      ? "text-indigo-600 dark:text-indigo-400"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => switchMode("sign-up")}
                className={`flex-1 py-2.5 rounded-xl items-center ${
                  mode === "sign-up"
                    ? "bg-white dark:bg-slate-900 shadow-sm"
                    : ""
                }`}
              >
                <Text
                  className={`font-bold text-sm ${
                    mode === "sign-up"
                      ? "text-indigo-600 dark:text-indigo-400"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <View className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl p-3 mb-4 flex-row items-start">
              <Ionicons
                name="alert-circle-outline"
                size={18}
                color="#e11d48"
                style={{ marginTop: 1 }}
              />
              <Text className="text-rose-700 dark:text-rose-300 text-xs font-medium ml-2 flex-1">
                {errorMessage}
              </Text>
            </View>
          )}

          {mode === "verify" ? (
            <View>
              <Text className="text-lg font-bold text-slate-900 dark:text-white mb-1">
                Verify your email
              </Text>
              <Text className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                We sent a 6-digit code to {emailAddress}.
              </Text>

              <Text className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                Verification Code
              </Text>
              <TextInput
                value={verificationCode}
                onChangeText={setVerificationCode}
                keyboardType="number-pad"
                placeholder="123456"
                placeholderTextColor="#94a3b8"
                className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white p-3.5 rounded-xl mb-5 border border-slate-200 dark:border-slate-700 text-center text-lg font-bold tracking-widest"
              />

              <TouchableOpacity
                onPress={onVerifyPress}
                disabled={loading}
                className="bg-indigo-600 py-4 rounded-xl items-center mb-3"
              >
                {loading ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text className="text-white font-bold text-base">
                    Verify & Continue
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setMode("sign-up")}
                className="py-2 items-center"
              >
                <Text className="text-xs font-semibold text-slate-500">
                  Back to Sign Up
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              {mode === "sign-up" && (
                <View className="flex-row gap-3 mb-4">
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                      First Name
                    </Text>
                    <TextInput
                      value={firstName}
                      onChangeText={setFirstName}
                      placeholder="Aarav"
                      placeholderTextColor="#94a3b8"
                      className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white p-3.5 rounded-xl border border-slate-200 dark:border-slate-700"
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                      Last Name
                    </Text>
                    <TextInput
                      value={lastName}
                      onChangeText={setLastName}
                      placeholder="Sharma"
                      placeholderTextColor="#94a3b8"
                      className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white p-3.5 rounded-xl border border-slate-200 dark:border-slate-700"
                    />
                  </View>
                </View>
              )}

              <Text className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                Email Address
              </Text>
              <TextInput
                autoCapitalize="none"
                keyboardType="email-address"
                value={emailAddress}
                placeholder="student@campus.edu"
                placeholderTextColor="#94a3b8"
                onChangeText={setEmailAddress}
                className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white p-3.5 rounded-xl mb-4 border border-slate-200 dark:border-slate-700"
              />

              <Text className="text-xs font-bold text-slate-500 uppercase mb-1.5">
                Password
              </Text>
              <View className="flex-row items-center bg-slate-100 dark:bg-slate-800 rounded-xl mb-6 border border-slate-200 dark:border-slate-700 pr-3">
                <TextInput
                  value={password}
                  placeholder="••••••••"
                  placeholderTextColor="#94a3b8"
                  secureTextEntry={!showPassword}
                  onChangeText={setPassword}
                  className="flex-1 text-slate-900 dark:text-white p-3.5"
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color="#64748b"
                  />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={mode === "sign-in" ? onSignInPress : onSignUpPress}
                disabled={loading}
                className="bg-indigo-600 py-4 rounded-xl items-center shadow-sm"
              >
                {loading ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text className="text-white font-bold text-base">
                    {mode === "sign-in" ? "Sign In" : "Create Account"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default function SignInScreen() {
  if (Platform.OS !== "web") {
    return <AuthViewWrapper />;
  }
  return <WebAuthScreen />;
}
