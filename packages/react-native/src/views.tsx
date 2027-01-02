import { useEffect, useRef, useState } from "react";
import { Animated, Easing, FlatList, Image, Linking, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { YouAskedError, badgeUrl, type FeatureRequest, type Notice, type RequestComment } from "./client";
import { useInternal, type Route } from "./context";
import { DidItWork } from "./DidItWork";
import { emptyTab, popularPart } from "./empty";
import { IconChevron, IconClose, IconFrame, IconImage, IconPlus, IconSend, IconSpark } from "./icons";
import { haptic } from "./platform";
import {
  AppAvatar,
  BigVote,
  Button,
  ConversationRow,
  Empty,
  FadeIn,
  GreenDot,
  Header,
  LinkButton,
  Linked,
  LockNote,
  RequestRow,
  Section,
  Skeleton,
  StatusPill,
  T,
  Tap,
  Toggle,
  ago,
  errorText,
  useLoad,
  useNative,
  whatsNewHeading,
} from "./ui";

const MAX_REPLY_IMAGES = 4;

type NavProps = { route: Route; setRoute: (r: Route) => void; onClose?: () => void };

/** Renders the current screen. Shared by the sheet and the embedded board. */
export function Navigator({ route, setRoute, onClose }: NavProps) {
  const { styles: s, keyless, config } = useInternal();
  const key = route.view === "home" ? `home${route.draft ?? ""}${route.focus ? "f" : ""}${route.topic ?? ""}` : route.view === "detail" ? `d${route.id}` : route.view;
  return (
    <>
      <FadeIn key={key}>
        {route.view === "home" ? (
          <Home route={route} setRoute={setRoute} onClose={onClose} />
        ) : route.view === "board" && !config?.private ? (
          <Board initialTab={route.tab} setRoute={setRoute} onClose={onClose} />
        ) : route.view === "detail" ? (
          <Detail id={route.id} from={route.from} setRoute={setRoute} onClose={onClose} />
        ) : (
          <Mine setRoute={setRoute} onClose={onClose} />
        )}
      </FadeIn>
      {keyless && (
        <T style={s.keyless}>
          Sample requests. Run <T style={s.bold}>npx youasked init</T> to connect.
        </T>
      )}
    </>
  );
}

// ---------------------------------------------------------------- home: a chat-style start screen

type ThreadItem =
  | { kind: "out"; text: string; images?: string[] }
  | { kind: "typing" }
  | { kind: "posted"; request: FeatureRequest }
  | { kind: "reply"; notice: Notice }
  | { kind: "error"; text: string };

/** Long messages keep their first line or sentence as the title and the full text as details. */
function splitMessage(text: string): { title: string; body: string } {
  const t = text.trim();
  if (t.length <= 120 && !t.includes("\n")) return { title: t, body: "" };
  const first = t.split("\n")[0];
  const sentence = first.match(/^(.{12,120}?[.!?])\s/)?.[1];
  const title = (sentence ?? first).slice(0, 120).trim();
  return { title, body: t };
}

function Bubble({ children, tone = "in", style }: { children: React.ReactNode; tone?: "in" | "out" | "win" | "error"; style?: object }) {
  const { styles: s } = useInternal();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, friction: 7, tension: 140, useNativeDriver: useNative }).start();
  }, [v]);
  return (
    <Animated.View
      style={[
        s.bubble,
        tone === "out" ? s.bubbleOut : s.bubbleIn,
        tone === "win" && s.bubbleWin,
        tone === "error" && s.bubbleError,
        style,
        { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function ReplyBubble({ notice, appName, onOpen }: { notice: Notice; appName: string; onOpen: () => void }) {
  const { styles: s } = useInternal();
  return (
    <Bubble>
      <T style={s.kicker}>
        {appName} replied about {notice.title}
      </T>
      <Pictures files={notice.replyAttachments} who={`Image from ${appName}`} />
      {notice.reply ? <T style={s.bubbleText}><Linked text={notice.reply} /></T> : null}
      <Tap onPress={onOpen}>
        <T style={s.bubbleLink}>Reply</T>
      </Tap>
    </Bubble>
  );
}

/** A short burst from the corner of a bubble when something they asked for has shipped. */
function Confetti() {
  const { theme } = useInternal();
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(p, { toValue: 1, duration: 950, easing: Easing.out(Easing.cubic), useNativeDriver: useNative }).start();
  }, [p]);
  const colors = [theme.accent, theme.green, theme.amber, "#ff7eb3"];
  return (
    <View style={{ position: "absolute", top: 14, right: 18, width: 0, height: 0, zIndex: 2 }}>
      {Array.from({ length: 14 }, (_, i) => {
        const angle = (Math.PI * (0.15 + (i / 13) * 0.7)) % Math.PI;
        const dist = 38 + (i % 4) * 14;
        const x = Math.round(Math.cos(angle) * dist * (i % 2 ? -1 : 1));
        const y = Math.round(-Math.sin(angle) * dist);
        return (
          <Animated.View
            key={i}
            style={{
              position: "absolute",
              left: -3,
              top: -3,
              width: 6,
              height: 9,
              borderRadius: 2,
              backgroundColor: colors[i % colors.length],
              opacity: p.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
                { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, y + 24] }) },
                { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${(i * 67) % 360}deg`] }) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}

function Typing() {
  const { styles: s } = useInternal();
  const v = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const loops = v.map((x, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(x, { toValue: 1, duration: 350, useNativeDriver: useNative }),
          Animated.timing(x, { toValue: 0.3, duration: 350, useNativeDriver: useNative }),
          Animated.delay(300 - i * 150),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [v]);
  return (
    <Bubble style={s.typing}>
      {v.map((x, i) => (
        <Animated.View key={i} style={[s.typingDot, { opacity: x }]} />
      ))}
    </Bubble>
  );
}

type Shot = { uri: string };
const MAX_SHOTS = 3;

function Home({ route, setRoute, onClose }: NavProps & { route: Extract<Route, { view: "home" }> }) {
  const { client, config, appName, appIcon, greeting, markSeen, answered, askLater, whatsNew, dismissWhatsNew, captureScreenshot, styles: s, theme } = useInternal();
  // Only the team reads what people write: their own conversations take the place of everyone's requests.
  const only = Boolean(config?.private);
  const top = useLoad(() => (only ? Promise.resolve([]) : client.list("top", "active")), [client, only]);
  const shipped = useLoad(() => (only ? Promise.resolve([]) : client.list("new", "shipped")), [client, only]);
  const popular = popularPart(top.data, shipped.data, shipped.error !== null);
  const own = useLoad(() => (only ? client.mine() : Promise.resolve([])), [client, only]);
  const [text, setText] = useState(route.draft ?? "");
  const [thread, setThread] = useState<ThreadItem[]>([]);
  const [similar, setSimilar] = useState<FeatureRequest[]>([]);
  const [notices] = useState<Notice[]>(() => config?.unseen ?? []);
  // What shipped since the last visit is shown once: read it now, then tell the server it's been seen.
  const [news] = useState(() => whatsNew);
  const [shots, setShots] = useState<Shot[]>([]);
  const [shotError, setShotError] = useState<string | null>(null);
  const [credit, setCredit] = useState(false);
  const [focused, setFocused] = useState(false);
  const [inputH, setInputH] = useState(0);
  const inputRef = useRef<TextInput>(null);
  const scrollRef = useRef<ScrollView>(null);
  const sending = thread.some((t) => t.kind === "typing");

  useEffect(() => {
    // A question stays until it's answered.
    const told = notices.filter((n) => !n.ask);
    if (told.length) markSeen(told.map((n) => n.id));
  }, [notices, markSeen]);

  useEffect(() => {
    if (news) dismissWhatsNew();
    if (news?.items.some((i) => i.mine)) haptic.success();
  }, [news, dismissWhatsNew]);

  // The team answering while this screen is open (the demo does this a few seconds after you post).
  const arrived = config?.unseen.filter((n) => n.kind === "reply" && !notices.some((o) => o.id === n.id)) ?? [];
  const arrivedKey = arrived.map((n) => n.id).join(",");
  useEffect(() => {
    if (!arrived.length) return;
    setThread((th) => [...th, ...arrived.map((notice) => ({ kind: "reply" as const, notice }))]);
    markSeen(arrived.map((n) => n.id));
    haptic.success();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivedKey]);

  useEffect(() => {
    if (!route.focus) return;
    // Wait for the sheet to finish sliding up, or the keyboard fights the animation.
    const t = setTimeout(() => inputRef.current?.focus(), 380);
    return () => clearTimeout(t);
  }, [route.focus]);

  useEffect(() => {
    if (thread.length) setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
  }, [thread]);

  useEffect(() => {
    const q = text.trim();
    // Not before we know who can read it: with "Only you" nothing is looked up.
    if (q.length < 4 || !config || only) {
      setSimilar([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      client
        .similar(q)
        .then((r) => alive && setSimilar(r.slice(0, 3)))
        .catch(() => {});
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [client, text, Boolean(config), only]);

  const addShot = async () => {
    setShotError(null);
    try {
      const shot = await captureScreenshot?.();
      if (shot) setShots((all) => [...all, { uri: shot.uri }]);
    } catch {
      setShotError("Couldn't capture the screen. You can still describe it in words.");
    }
  };

  const send = async () => {
    const message = text.trim();
    if (message.length < 3 || sending) return;
    const attached = shots;
    const credited = credit && Boolean(config?.canCredit);
    setText("");
    setInputH(0);
    setSimilar([]);
    setShots([]);
    setShotError(null);
    setCredit(false);
    haptic.light();
    setThread((th) => [...th, { kind: "out", text: message, images: attached.map((x) => x.uri) }, { kind: "typing" }]);
    const { title, body } = splitMessage(message);
    try {
      const attachments = await Promise.all(
        attached.map(async (x) => client.upload(await (await fetch(x.uri)).blob()).then((a) => a.id)),
      );
      const [request] = await Promise.all([
        client.create({ title, body, attachments, context: route.topic ? { topic: route.topic } : undefined, credit: credited }),
        new Promise<void>((r) => setTimeout(r, 650)),
      ]);
      setThread((th) => [...th.filter((t) => t.kind !== "typing"), { kind: "posted", request }]);
      haptic.success();
    } catch (err) {
      setThread((th) => [
        ...th.filter((t) => t.kind !== "typing" && !(t.kind === "out" && t.text === message)),
        { kind: "error", text: errorText(err instanceof YouAskedError ? err.code : "network") },
      ]);
      setText(message);
      setShots(attached);
      setCredit(credited);
    }
  };

  const chatting = thread.length > 0;
  const openRequest = (id: string) => setRoute({ view: "detail", id, from: "home" });
  const asking = route.topic && route.placeholder ? route.topic : null;
  const placeholder = route.placeholder ?? (only ? "Message the team…" : "An idea, or what's not working…");
  const yours = news?.items.find((i) => i.mine);
  // Shipped notices for things already listed in the "what's new" bubble would just say it twice.
  const listed = new Set(news?.items.map((i) => i.id));
  const shownNotices = notices.filter((n) => !(n.kind === "shipped" && !n.ask && listed.has(n.requestId)) && !(n.ask && !config?.unseen.some((o) => o.id === n.id)));
  const canSend = text.trim().length >= 3 && !sending;

  return (
    <>
      <Header
        leading={<AppAvatar icon={appIcon} />}
        title={appName}
        subtitle={only ? "Messages to the team" : "Ideas, problems and what's new"}
        onClose={onClose}
      />
      <ScrollView
        ref={scrollRef}
        style={s.body}
        contentContainerStyle={[s.bodyContent, s.chat]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={useNative ? "interactive" : "none"}
        showsVerticalScrollIndicator={false}
      >
        <Bubble>
          <T style={s.bubbleText}>
            {asking ? `Let's talk about ${asking}. What's missing, or what bugs you?` : (greeting ?? (only ? `Hi! Questions, ideas, something not working? Tell us here. Only the ${appName} team sees what you send.` : `Hey! Got an idea for ${appName}, or something not working? Tell us here.`))}
          </T>
        </Bubble>
        {news && (
          <Bubble tone={yours ? "win" : "in"} style={s.bubbleNews}>
            {yours && <Confetti />}
            <T style={s.kicker}>{whatsNewHeading(news.total)}</T>
            <View style={{ width: "100%" }}>
              {news.items.map((i, idx) => (
                <Tap
                  key={i.id}
                  scale={false}
                  onPress={() => openRequest(i.id)}
                  style={[s.newsItem, idx === 0 && { borderTopWidth: 0 }]}
                >
                  <GreenDot />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T style={s.newsTitle}>{i.title}</T>
                    {i.mine && <T style={s.newsYou}>You asked for this</T>}
                  </View>
                  <IconChevron color={theme.muted} size={16} />
                </Tap>
              ))}
            </View>
            {yours && <T style={s.bubbleText}>That one was yours. Thanks for asking.</T>}
            {news.total > news.items.length && (
              <Tap onPress={() => setRoute({ view: "board", tab: "shipped" })}>
                <T style={s.bubbleLink}>See all {news.total}</T>
              </Tap>
            )}
          </Bubble>
        )}
        {shownNotices.map((n) =>
          n.kind === "reply" ? (
            <ReplyBubble key={n.id} notice={n} appName={appName} onOpen={() => openRequest(n.requestId)} />
          ) : n.ask ? (
            <Bubble key={n.id} style={s.bubbleAsk}>
              <DidItWork notice={n} onDone={() => answered(n)} onLater={() => askLater(n)} />
            </Bubble>
          ) : (
            <Bubble key={n.id} tone="win">
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <GreenDot size={18} />
                <T style={s.liveText}>It's live</T>
              </View>
              <T style={s.bubbleText}>
                You asked for <T style={s.bold}>{n.title}</T>. {n.shipNote ? <Linked text={n.shipNote} /> : "Thanks for asking."}
              </T>
              <Tap onPress={() => openRequest(n.requestId)}>
                <T style={s.bubbleLink}>See it</T>
              </Tap>
            </Bubble>
          ),
        )}

        {!chatting && only && (
          <>
            {own.data && own.data.length > 0 && (
              <Section title="Your conversations" action={own.data.length > 4 ? "See all" : undefined} onAction={() => setRoute({ view: "mine" })}>
                <View>
                  {own.data.slice(0, 4).map((r, i, arr) => (
                    <ConversationRow key={r.id} request={r} onOpen={() => openRequest(r.id)} last={i === arr.length - 1} />
                  ))}
                </View>
              </Section>
            )}
            {own.error && <T style={s.note}>{errorText(own.error)}</T>}
            <LockNote />
          </>
        )}

        {!chatting && !only && (
          <>
            {(top.error || popular !== "left out") && (
              <Section title="Popular right now" action="See all" onAction={() => setRoute({ view: "board" })}>
                {top.error ? (
                  <T style={s.note}>{errorText(top.error)}</T>
                ) : popular === "loading" ? (
                  <Skeleton rows={2} />
                ) : popular === "list" ? (
                  <View style={s.list}>
                    {top.data?.slice(0, 3).map((r) => (
                      <RequestRow key={r.id} client={client} request={r} compact onOpen={() => openRequest(r.id)} />
                    ))}
                  </View>
                ) : (
                  <T style={s.note}>{shipped.error ? "No open requests right now." : "No requests yet. Yours could be the first."}</T>
                )}
              </Section>
            )}
            {shipped.data && shipped.data.length > 0 && (
              <Section title="Recently shipped" action="All" onAction={() => setRoute({ view: "board", tab: "shipped" })}>
                <View>
                  {shipped.data.slice(0, 3).map((r, i, arr) => (
                    <Tap
                      key={r.id}
                      scale={false}
                      onPress={() => openRequest(r.id)}
                      style={[s.shippedRow, i === arr.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <GreenDot />
                      <T style={s.shippedTitle} numberOfLines={1}>
                        {r.title}
                      </T>
                      <T style={s.shippedWhen}>{r.shippedAt ? ago(r.shippedAt) : ""}</T>
                    </Tap>
                  ))}
                </View>
              </Section>
            )}
          </>
        )}

        {thread.map((t, i) =>
          t.kind === "out" ? (
            <Bubble key={i} tone="out">
              {t.images?.map((uri) => (
                <Image key={uri} source={{ uri }} style={{ width: 200, height: 120, borderRadius: 12 }} accessibilityLabel="Your screenshot" />
              ))}
              <T style={[s.bubbleText, s.bubbleTextOut]}>{t.text}</T>
            </Bubble>
          ) : t.kind === "typing" ? (
            <Typing key={i} />
          ) : t.kind === "reply" ? (
            <ReplyBubble key={i} notice={t.notice} appName={appName} onOpen={() => openRequest(t.notice.requestId)} />
          ) : t.kind === "posted" ? (
            <Bubble key={i}>
              <T style={s.bubbleText}>
                {only ? (
                  `Sent. Only the ${appName} team can see it, and they'll reply right here.`
                ) : (
                  <>
                    Got it. <T style={s.bold}>{t.request.title}</T> is on the board, where others can see it too. We'll tell you right here when there's news.
                  </>
                )}
              </T>
              <Tap onPress={() => openRequest(t.request.id)}>
                <T style={s.bubbleLink}>{only ? "Open conversation" : "View request"}</T>
              </Tap>
            </Bubble>
          ) : (
            <Bubble key={i} tone="error">
              <T style={s.bubbleText} accessibilityRole="alert">
                {t.text}
              </T>
            </Bubble>
          ),
        )}
        {chatting && !sending && !only && (
          <Tap onPress={() => setRoute({ view: "board" })} style={s.chip}>
            <T style={s.chipText}>See what others asked for</T>
          </Tap>
        )}
      </ScrollView>

      <View style={s.composerWrap}>
        {similar.length > 0 && (
          <View style={s.tray}>
            <T style={s.trayH}>Sounds like one of these. Vote instead?</T>
            <View style={s.list}>
              {similar.map((r) => (
                <RequestRow key={r.id} client={client} request={r} compact onTint onOpen={() => openRequest(r.id)} />
              ))}
            </View>
          </View>
        )}
        {shots.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {shots.map((x, i) => (
              <View key={x.uri} style={s.shot}>
                <Image source={{ uri: x.uri }} style={s.shotImg} />
                <T style={{ fontSize: 13, fontWeight: "600" }}>Screenshot{shots.length > 1 ? ` ${i + 1}` : ""}</T>
                <Tap
                  accessibilityLabel="Remove screenshot"
                  onPress={() => setShots((all) => all.filter((y) => y !== x))}
                  style={[s.iconBtn, s.iconBtnPlain, { width: 24, height: 24 }]}
                >
                  <IconClose color={theme.muted} size={13} />
                </Tap>
              </View>
            ))}
          </View>
        )}
        <View style={[s.composer, focused && s.composerFocus]}>
          <TextInput
            ref={inputRef}
            style={[s.input, { height: Math.max(40, Math.min(inputH, 132)) }, theme.fontFamily ? { fontFamily: theme.fontFamily } : null]}
            multiline
            value={text}
            onChangeText={setText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onContentSizeChange={(e) => setInputH(e.nativeEvent.contentSize.height)}
            placeholder={placeholder}
            placeholderTextColor={theme.muted}
            accessibilityLabel={asking ? placeholder : only ? "Message the team" : "Tell us an idea or a problem"}
            maxLength={2000}
            textAlignVertical="center"
            selectionColor={theme.accent}
            keyboardAppearance={theme.mode}
          />
          <Tap onPress={send} disabled={!canSend} accessibilityLabel="Send" style={[s.send, !canSend && s.sendOff]}>
            <IconSend color={theme.accentFg} />
          </Tap>
        </View>
        {(captureScreenshot || (config?.canCredit && text.trim().length > 0)) && (
          <View style={s.tools}>
            {captureScreenshot ? (
              <Tap onPress={addShot} disabled={sending || shots.length >= MAX_SHOTS} style={s.tool}>
                <IconFrame color={theme.accent} size={16} />
                <T style={s.toolText}>Show us</T>
              </Tap>
            ) : (
              <View />
            )}
            {config?.canCredit && text.trim().length > 0 && (
              <Tap
                accessibilityRole="switch"
                accessibilityState={{ checked: credit }}
                onPress={() => setCredit((c) => !c)}
                scale={false}
                style={s.switchRow}
              >
                <T style={[s.switchLabel, credit && s.switchLabelOn]}>Credit me when it ships</T>
                <Toggle on={credit} />
              </Tap>
            )}
          </View>
        )}
        {shotError && (
          <T style={s.note} accessibilityRole="alert">
            {shotError}
          </T>
        )}
        {config?.watermark && (
          <T style={s.mark} accessibilityRole="link" onPress={() => Linking.openURL(badgeUrl(config.app?.name)).catch(() => {})} suppressHighlighting>
            Feedback by YouAsked
          </T>
        )}
      </View>
    </>
  );
}

// ---------------------------------------------------------------- full board

const TABS = [
  { key: "top", label: "Top", sort: "top", status: "active" },
  { key: "new", label: "New", sort: "new", status: "active" },
  { key: "shipped", label: "Shipped", sort: "new", status: "shipped" },
] as const;

function Board({
  initialTab,
  setRoute,
  onClose,
}: {
  initialTab?: "top" | "new" | "shipped";
  setRoute: (r: Route) => void;
  onClose?: () => void;
}) {
  const { client, title, styles: s, theme } = useInternal();
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS.find((t) => t.key === initialTab) ?? TABS[0]);
  // With nothing open, whether anything has shipped decides what an empty tab says. Undefined when we can't tell.
  const [everShipped, setEverShipped] = useState<boolean | undefined>();
  const { data, error, refresh, refreshing } = useLoad(async () => {
    const rows = await client.list(tab.sort, tab.status);
    if (!rows.length && tab.key !== "shipped") setEverShipped(await client.list("new", "shipped").then((l) => l.length > 0, () => undefined));
    return rows;
  }, [client, tab.key]);
  const [emptyTitle, emptyText] = emptyTab(tab.key, everShipped);

  return (
    <>
      <Header
        title={title}
        onBack={() => setRoute({ view: "home" })}
        onClose={onClose}
        right={<LinkButton label="Yours" onPress={() => setRoute({ view: "mine" })} />}
      />
      <View style={s.tabs} accessibilityRole="tablist">
        {TABS.map((t) => (
          <Tap
            key={t.key}
            scale={false}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab.key === t.key }}
            onPress={() => setTab(t)}
            style={[s.tab, tab.key === t.key && s.tabOn]}
          >
            <T style={[s.tabText, tab.key === t.key && s.tabTextOn]}>{t.label}</T>
          </Tap>
        ))}
      </View>
      {error ? (
        <Empty title="Couldn't load requests">{errorText(error)}</Empty>
      ) : !data ? (
        <View style={s.bodyContent}>
          <Skeleton />
        </View>
      ) : (
        <FlatList
          style={s.body}
          contentContainerStyle={[s.bodyContent, s.list, data.length === 0 && { flexGrow: 1 }]}
          data={data}
          keyExtractor={(r) => r.id}
          renderItem={({ item }) => <RequestRow client={client} request={item} onOpen={() => setRoute({ view: "detail", id: item.id, from: "board" })} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.muted} />}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Empty title={emptyTitle}>{emptyText}</Empty>
          }
        />
      )}
      <View style={s.foot}>
        <Button label="Request a feature" icon={<IconPlus color={theme.accentFg} />} onPress={() => setRoute({ view: "home", focus: true })} />
      </View>
    </>
  );
}

// ---------------------------------------------------------------- one request

function Detail({ id, from, setRoute, onClose }: { id: string; from?: "home" | "board" | "mine"; setRoute: (r: Route) => void; onClose?: () => void }) {
  const { client, config, markSeen, appName, appIcon, pickImage, styles: s, theme } = useInternal();
  const only = Boolean(config?.private);
  const { data, error, setData } = useLoad(() => client.get(id), [client, id]);

  // Opening a request someone was told about counts as seeing it. A question waits for its answer.
  const unseenHere = config?.unseen.filter((n) => n.requestId === id && !n.ask).map((n) => n.id).join(",") ?? "";
  const loaded = useRef(false);
  loaded.current = Boolean(data);
  useEffect(() => {
    if (!unseenHere) return;
    markSeen(unseenHere.split(","));
    // A reply that lands while you're reading shows up in the thread.
    if (loaded.current) {
      client
        .get(id)
        .then((d) => setData(d))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unseenHere, markSeen]);
  const [reply, setReply] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [replyH, setReplyH] = useState(0);
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [voted, setVoted] = useState<boolean | null>(null);
  const [early, setEarly] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const remove = async () => {
    if (!data?.request || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await client.remove(data.request.id);
      haptic.light();
      setRoute({ view: "mine" });
    } catch (err) {
      setDeleteError(errorText(err instanceof YouAskedError ? err.code : "network", err instanceof YouAskedError ? err.detail : undefined));
      setDeleting(false);
    }
  };
  useEffect(() => setEarly(Boolean(data?.earlyAccess)), [data?.earlyAccess]);

  const toggleEarly = async () => {
    if (!data?.request) return;
    const before = early;
    haptic.light();
    setEarly(!before);
    try {
      setEarly((await client.earlyAccess(data.request.id)).earlyAccess);
    } catch {
      setEarly(before);
    }
  };

  useEffect(() => {
    if (data?.redirect) setRoute({ view: "detail", id: data.redirect });
  }, [data?.redirect, setRoute]);

  const request = data?.request;
  const comments = data?.comments ?? [];

  const attach = async () => {
    if (!pickImage || picked.length >= MAX_REPLY_IMAGES) return;
    try {
      const img = await pickImage();
      if (img) {
        setReplyError(null);
        setPicked((all) => [...all, img.uri].slice(0, MAX_REPLY_IMAGES));
      }
    } catch {
      setReplyError("Couldn't open your photos.");
    }
  };

  const send = async () => {
    if ((!reply.trim() && !picked.length) || sending || !request) return;
    setSending(true);
    setReplyError(null);
    try {
      const ids = await Promise.all(picked.map(async (uri) => client.upload(await (await fetch(uri)).blob()).then((a) => a.id)));
      const c = await client.comment(request.id, reply.trim(), ids);
      setData({ ...data, comments: [...comments, c], request: { ...request, comments: request.comments + 1 } });
      setReply("");
      setPicked([]);
      setReplyH(0);
      haptic.light();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (err) {
      const code = err instanceof YouAskedError ? err.code : "network";
      setReplyError(code === "too_large" ? "Images can be up to 2 MB each." : code === "bad_image" ? "Use a PNG, JPEG or WebP image." : errorText(code));
    } finally {
      setSending(false);
    }
  };

  const canSend = (reply.trim().length > 0 || picked.length > 0) && !sending;

  return (
    <>
      <Header title="" onBack={() => setRoute({ view: from ?? "board" })} onClose={onClose} />
      <ScrollView
        ref={scrollRef}
        style={s.body}
        contentContainerStyle={s.bodyContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={useNative ? "interactive" : "none"}
        showsVerticalScrollIndicator={false}
      >
        {error ? (
          <Empty title={error === "not_found" ? "This request was removed." : "Couldn't load this request"}>
            {error === "not_found" ? undefined : errorText(error)}
          </Empty>
        ) : !request ? (
          <Skeleton />
        ) : (
          <>
            <View style={s.detailMeta}>
              {request.status !== "open" && <StatusPill status={request.status} />}
              <T style={s.ref}>YA-{request.number}</T>
            </View>
            <T style={s.detailTitle} accessibilityRole="header">
              {request.title}
            </T>
            {request.body && request.body !== request.title ? <T style={s.text}><Linked text={request.body} /></T> : null}
            {data?.attachments?.map((a) => (
              <Image
                key={a.id}
                source={{ uri: a.url }}
                resizeMode="cover"
                style={{ width: "100%", height: 200, borderRadius: theme.radius, marginTop: 12, backgroundColor: theme.surface }}
                accessibilityLabel="Screenshot attached to this request"
              />
            ))}
            {only ? <LockNote /> : <BigVote client={client} request={request} onChange={setVoted} />}
            {(request.status === "planned" || request.status === "in_progress") && (voted ?? request.voted) && (
              <Tap
                accessibilityRole="switch"
                accessibilityState={{ checked: early }}
                onPress={toggleEarly}
                scale={false}
                style={s.early}
              >
                <View style={[s.cardIcon, { width: 32, height: 32 }, early && s.cardIconOn]}>
                  <IconSpark color={early ? theme.accentFg : theme.accent} size={17} />
                </View>
                <View style={s.menuText}>
                  <T style={s.menuLabel}>Try it early</T>
                  <T style={s.menuSub}>{early ? "You're on the list. We'll let you in first." : "Get access before everyone else"}</T>
                </View>
                <Toggle on={early} />
              </Tap>
            )}
            {/* What people write to the team can be a question or a complaint, so it isn't called something they asked for. */}
            {request.mine && !only && request.status !== "shipped" && (
              <T style={s.note}>You asked for this. We'll tell you here when it ships.</T>
            )}
            {data?.canDelete &&
              (confirmDelete ? (
                <View style={s.deleteRow}>
                  <T style={s.note}>Delete this request? This can't be undone.</T>
                  <View style={s.deleteActions}>
                    <Tap onPress={remove} disabled={deleting} accessibilityRole="button">
                      <T style={[s.deleteLink, s.deleteDanger]}>{deleting ? "Deleting…" : "Delete"}</T>
                    </Tap>
                    <Tap onPress={() => setConfirmDelete(false)} disabled={deleting} accessibilityRole="button">
                      <T style={s.deleteLink}>Keep it</T>
                    </Tap>
                  </View>
                </View>
              ) : (
                <Tap onPress={() => setConfirmDelete(true)} accessibilityRole="button" style={s.deleteRow}>
                  <T style={[s.deleteLink, s.deleteQuiet]}>Delete my request</T>
                </Tap>
              ))}
            {deleteError && <T style={s.note}>{deleteError}</T>}
            {request.status === "shipped" && (
              <View style={s.callout}>
                <GreenDot size={20} />
                <T style={s.calloutText}>
                  <T style={s.bold}>It's live.</T>
                  {request.shipNote ? <> <Linked text={request.shipNote} /></> : " Thanks for asking."}
                  {request.creditName ? `\nThanks to ${request.creditName} for asking.` : ""}
                </T>
              </View>
            )}
            <T style={s.sectionH}>Conversation</T>
            {comments.length === 0 ? (
              <T style={[s.text, s.textMuted]}>No messages yet. Add details or ask a question below.</T>
            ) : (
              <View style={s.thread}>
                {comments.map((c) => (
                  <Message key={c.id} comment={c} appName={appName} appIcon={appIcon} />
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      {request && (
        <View style={s.composerBar}>
          {picked.length > 0 && (
            <View style={s.replyShots}>
              {picked.map((uri) => (
                <View key={uri}>
                  <Image source={{ uri }} style={s.replyShot} accessibilityLabel="Image to send" />
                  <Tap accessibilityLabel="Remove image" onPress={() => setPicked((all) => all.filter((x) => x !== uri))} style={s.replyShotX}>
                    <IconClose color={theme.bg} size={11} />
                  </Tap>
                </View>
              ))}
            </View>
          )}
          <View style={[s.composer, focused && s.composerFocus]}>
            <TextInput
              style={[s.input, { height: Math.max(40, Math.min(replyH, 132)) }, theme.fontFamily ? { fontFamily: theme.fontFamily } : null]}
              multiline
              value={reply}
              onChangeText={setReply}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onContentSizeChange={(e) => setReplyH(e.nativeEvent.contentSize.height)}
              placeholder="Message"
              placeholderTextColor={theme.muted}
              accessibilityLabel="Message"
              maxLength={1000}
              textAlignVertical="center"
              selectionColor={theme.accent}
              keyboardAppearance={theme.mode}
            />
            {pickImage && (
              <Tap onPress={attach} disabled={sending || picked.length >= MAX_REPLY_IMAGES} accessibilityLabel="Attach an image" style={[s.attach, picked.length >= MAX_REPLY_IMAGES && s.sendOff]}>
                <IconImage color={theme.muted} />
              </Tap>
            )}
            <Tap onPress={send} disabled={!canSend} accessibilityLabel="Send comment" style={[s.send, !canSend && s.sendOff]}>
              <IconSend color={theme.accentFg} />
            </Tap>
          </View>
          {replyError && <T style={s.note} accessibilityRole="alert">{replyError}</T>}
        </View>
      )}
    </>
  );
}

/** Images in a message: thumbnails that open the full picture in the browser. */
function Pictures({ files, who }: { files?: { id: string; url: string }[]; who: string }) {
  const { styles: s } = useInternal();
  if (!files?.length) return null;
  return (
    <View style={s.pics}>
      {files.map((f, i) => (
        <Tap key={f.id} onPress={() => void Linking.openURL(f.url)} accessibilityLabel={`${who} ${i + 1}, open full size`} scale={false}>
          <Image source={{ uri: f.url }} style={[s.pic, files.length === 1 && s.picOne]} resizeMode="cover" />
        </Tap>
      ))}
    </View>
  );
}

/** Team replies read as messages from the app, yours sit on the right like any chat. */
function Message({ comment, appName, appIcon }: { comment: RequestComment; appName: string; appIcon: ReturnType<typeof useInternal>["appIcon"] }) {
  const { styles: s, theme } = useInternal();
  const when = <T style={s.msgMetaText}>{ago(comment.createdAt)}</T>;
  if (comment.mine) {
    return (
      <View style={s.msgOut}>
        <View style={[s.bubble, s.bubbleOut, { maxWidth: "100%" }]}>
          <Pictures files={comment.attachments} who="Your image" />
          {comment.body ? <T style={[s.bubbleText, s.bubbleTextOut]}><Linked text={comment.body} linkColor={theme.accentFg} /></T> : null}
        </View>
        <View style={s.msgMeta}>{when}</View>
      </View>
    );
  }
  return (
    <View style={s.msg}>
      {comment.team && appIcon ? <AppAvatar icon={appIcon} size={26} round /> : null}
      <View style={s.msgBody}>
        <View style={s.msgMeta}>
          <T style={s.msgWho}>{comment.team ? appName : comment.author || "Someone"}</T>
          {comment.team && (
            <View style={s.teamTag}>
              <T style={s.teamTagText}>Team</T>
            </View>
          )}
          {when}
        </View>
        <View style={[s.bubble, s.bubbleIn, { maxWidth: "100%" }]}>
          <Pictures files={comment.attachments} who={comment.team ? `Image from ${appName}` : "Image"} />
          {comment.body ? <T style={s.bubbleText}><Linked text={comment.body} /></T> : null}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- yours

function Mine({ setRoute, onClose }: { setRoute: (r: Route) => void; onClose?: () => void }) {
  const { client, config, appName, styles: s, theme } = useInternal();
  const only = Boolean(config?.private);
  const { data, error, refresh, refreshing } = useLoad(() => client.mine(), [client]);
  return (
    <>
      <Header title={only ? "Your conversations" : "Your requests"} onBack={() => setRoute({ view: only ? "home" : "board" })} onClose={onClose} />
      {error ? (
        <Empty title={only ? "Couldn't load your conversations" : "Couldn't load your requests"}>{errorText(error)}</Empty>
      ) : !data ? (
        <View style={s.bodyContent}>
          <Skeleton />
        </View>
      ) : (
        <FlatList
          style={s.body}
          contentContainerStyle={[s.bodyContent, s.list, data.length === 0 && { flexGrow: 1 }]}
          data={data}
          keyExtractor={(r) => r.id}
          renderItem={({ item }) => {
            const onOpen = () => setRoute({ view: "detail", id: item.id, from: "mine" });
            return only ? <ConversationRow request={item} onOpen={onOpen} /> : <RequestRow client={client} request={item} onOpen={onOpen} />;
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.muted} />}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<Empty title="Nothing yet">{only ? `Messages you send to the ${appName} team show up here, with their replies.` : "Requests you post or vote on show up here, with their status."}</Empty>}
        />
      )}
      <View style={s.foot}>
        <Button label={only ? "New message" : "Request a feature"} icon={<IconPlus color={theme.accentFg} />} onPress={() => setRoute({ view: "home", focus: true })} />
      </View>
    </>
  );
}
