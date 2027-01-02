import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { YouAskedError, type Notice } from "./client";
import { useInternal } from "./context";
import { IconCheck, IconClose } from "./icons";
import { haptic } from "./platform";
import { Button, Linked, T, Tap, errorText } from "./ui";

/**
 * "Is it working now?" for somebody who reported a problem that has been fixed. On a phone the fix may be in an update
 * they don't have yet, so they can say so: nothing is sent, and they're asked again the next time the app starts.
 */
export function DidItWork({ notice, onDone, onLater }: { notice: Notice; onDone: () => void; onLater: () => void }) {
  const { client, styles: s, theme } = useInternal();
  const [step, setStep] = useState<"ask" | "stuck" | "thanks" | "again" | "later">("ask");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finished = step === "thanks" || step === "again" || step === "later";
  const done = useRef(onDone);
  done.current = step === "later" ? onLater : onDone;

  const open = useRef(true);

  // The thanks stays for a moment. Closing the sheet before that, or before the answer is in, still counts as answered.
  useEffect(() => {
    if (!finished) return;
    let told = false;
    const tell = () => {
      if (!told) done.current();
      told = true;
    };
    const t = setTimeout(tell, 2600);
    return () => {
      clearTimeout(t);
      tell();
    };
  }, [finished]);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const answer = async (working: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await client.outcome(notice.requestId, working, note.trim() || undefined);
      if (!open.current) return done.current();
      haptic.success();
      setStep(working ? "thanks" : "again");
    } catch (e) {
      setError(errorText(e instanceof YouAskedError ? e.code : null));
      setBusy(false);
    }
  };

  if (finished) {
    return (
      <View accessibilityLiveRegion="polite" style={s.askDone}>
        <IconCheck color={theme.green} size={18} />
        <T style={s.askDoneText}>{step === "thanks" ? "Great, thanks for telling us." : step === "again" ? "Thanks. We'll look again and reply here." : "No problem. We'll ask again next time."}</T>
      </View>
    );
  }
  return (
    <View style={{ alignSelf: "stretch" }}>
      <View style={s.toastTop}>
        {step === "ask" ? <T style={s.kicker}>We think this is fixed</T> : <T style={[s.toastTitle, { flex: 1, marginTop: 0 }]}>Sorry. What do you see now?</T>}
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onDone} hitSlop={10} style={{ margin: -4, padding: 4 }}>
          <IconClose color={theme.muted} size={18} />
        </Pressable>
      </View>
      {step === "ask" && <T style={s.toastTitle}>Is it working now?</T>}
      <T style={s.toastNote}>You told us: “{notice.title}”</T>
      {step === "ask" && notice.shipNote ? (
        <T style={[s.toastNote, { color: theme.fg }]}>
          <Linked text={notice.shipNote} />
        </T>
      ) : null}
      {step === "stuck" && (
        <TextInput
          style={[s.askNote, theme.fontFamily ? { fontFamily: theme.fontFamily } : null]}
          multiline
          autoFocus
          maxLength={1000}
          value={note}
          onChangeText={setNote}
          placeholder="What happened? (optional)"
          placeholderTextColor={theme.muted}
          accessibilityLabel="Sorry. What do you see now?"
          textAlignVertical="top"
          selectionColor={theme.accent}
          keyboardAppearance={theme.mode}
        />
      )}
      {error && (
        <T accessibilityRole="alert" style={s.askError}>
          {error}
        </T>
      )}
      {step === "ask" ? (
        <>
          <View style={s.toastActions}>
            <Button small ghost label="Working now" onPress={() => answer(true)} style={{ flex: 1 }} />
            <Button small ghost label="Still stuck" onPress={() => !busy && setStep("stuck")} style={{ flex: 1 }} />
          </View>
          <Tap onPress={() => !busy && setStep("later")} style={s.askLater}>
            <T style={s.askLaterText}>I haven't updated yet</T>
          </Tap>
        </>
      ) : (
        <View style={s.toastActions}>
          <Button small label="Send" onPress={() => answer(false)} style={{ flex: 1 }} />
          <Button small ghost label="Back" onPress={() => !busy && setStep("ask")} style={{ flex: 1 }} />
        </View>
      )}
    </View>
  );
}
