import { PageHead, Prose } from "./Page";

const CONTACT = "hello@youasked.dev";
const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;

export function PrivacyPage() {
  return (
    <>
      <PageHead path="/privacy" eyebrow="Legal" title="Privacy policy" lede="Last updated 2 January 2027" />
      <div className="wrap narrow-doc">
        <Prose>
          <p>
            YouAsked is run by Teo Jun Yong Aden (Aden Teo), trading as YouAsked, Singapore. This page explains what we handle, why, and who helps us do it. Questions: <Mail />.
          </p>

          <h2>Developer accounts</h2>
          <p>
            When you sign in we store your email, and your name and avatar if you use Google or GitHub. You can also sign in with an email link. We use this to run your account, workspaces and billing, and to email you once when somebody asks for something in your app and you have no alerts on.
          </p>

          <h2>Test apps made from the command line</h2>
          <p>
            <code>npx youasked init</code> makes an app without an account. It sends us the app&rsquo;s name, the kind of project (such as Next.js) and which tool ran it (such as Claude Code). It sends nothing about your code. We also keep the network address it came from, to limit how many apps can be made from one place, and delete it within two days.
          </p>

          <h2>What apps send about their users</h2>
          <p>YouAsked is used inside other developers&rsquo; apps. When someone opens a page or screen with the widget on it, even if they never touch it, it sends us:</p>
          <ul>
            <li>a random ID made for that phone or browser, and the app&rsquo;s own ID for them if the app passes one;</li>
            <li>their email and name, only if the app chooses to pass them;</li>
            <li>the app&rsquo;s version, and the kind of phone or browser with its version. We keep these only with something they write;</li>
            <li>their network address and language setting, as any website gets. We use the address to stop abuse and delete it within a few hours, and we don&rsquo;t use the language.</li>
          </ul>
          <p>When they use it, it also sends us:</p>
          <ul>
            <li>the text of their requests and comments, their votes, and the pictures they add;</li>
            <li>on a website, the page they were on, without anything after a ? or # in its address. In any app, the topic the app gave it, if there is one.</li>
          </ul>
          <p>
            Some apps let everyone read each other&rsquo;s requests. There, the widget checks what someone is writing against existing requests while they type, so they can join one instead. We use that text for the answer and then it&rsquo;s gone: we don&rsquo;t store it or write it to a log. Where only the app&rsquo;s team can read, nothing they write is sent before they press Send.
          </p>
          <p>Only the app&rsquo;s team can see the page, the phone or browser, and the email. Other people using the app never do.</p>
          <p>
            The developer of the app decides what to send and is the controller of that data. We process it on their behalf. If you use an app that uses YouAsked and want your data removed, ask that app&rsquo;s developer, or write to us and we will pass it on.
          </p>

          <h2>Cookies and device storage</h2>
          <p>
            We set a session cookie on youasked.dev to keep developers signed in. If you arrive through a link with a code in it, such as the &ldquo;Feedback by YouAsked&rdquo; line in an app, a second cookie remembers that code for 90 days, so that a new account can say how it found us. The widget stores an anonymous ID in the device&rsquo;s local storage so a visitor can vote and get replies without an account. We don&rsquo;t use advertising cookies, and we don&rsquo;t follow anyone around the web.
          </p>

          <h2>What we count on this site</h2>
          <p>
            We keep daily totals: how often each page was opened, which site or search engine visits came from, whether a person or an AI assistant was reading, and how often people copied the install command, signed in or opened checkout. They are numbers only. We don&rsquo;t keep who it was, their network address or anything else that could identify them.
          </p>

          <h2>Who else handles data</h2>
          <ul>
            <li>
              <b>Cloudflare:</b> hosting, database, file storage, Workers AI and email sending.
            </li>
            <li>
              <b>jsDelivr:</b> delivers the widget&rsquo;s file to websites that add it with our script tag. Their visitors&rsquo; browsers fetch it from there.
            </li>
            <li>
              <b>Stripe:</b> billing. We never see full card numbers.
            </li>
            <li>
              <b>Google and GitHub:</b> sign-in.
            </li>
            <li>
              <b>Telegram, Slack and Discord:</b> only when a developer connects them to receive requests.
            </li>
            <li>
              <b>ScrapeCreators:</b> fetches public Reddit posts for the Heard elsewhere feature. Only public posts and App Store reviews are read.
            </li>
          </ul>

          <h2 id="ai-assistants">AI assistants (MCP connector)</h2>
          <p>
            You can connect an AI assistant, such as Claude, to your YouAsked account at api.youasked.dev/mcp. You sign in and approve each connection. We store the assistant&rsquo;s name, when you connected it and when it last used the connection, plus the access tokens, which are kept only as one-way hashes. You can see and disconnect connections under Agents in the dashboard, and disconnecting stops access at once.
          </p>
          <p>
            Once connected, the assistant can read the feature requests, comments and vote counts of the apps in your workspaces, reply as your team, change a request&rsquo;s status and merge duplicates. For apps in private mode that includes each person&rsquo;s one-to-one conversation with your team, and replies reach only that person (or everyone linked to the same request, when you ask). We send it that content so it can answer you. It does not receive your secret keys, billing details or the email addresses of the people who asked. What the assistant does with the content you receive in a chat is covered by that assistant&rsquo;s own privacy policy.
          </p>

          <h2>No selling, no ads</h2>
          <p>We don&rsquo;t sell data, and we don&rsquo;t show ads.</p>

          <h2>Your rights</h2>
          <p>
            You can ask for access to your data, a copy of it, or deletion. Developers can export their data from the dashboard. For anything else, or for deletion, email <Mail />. We keep data while an account is active and delete it within 30 days of a deletion request.
          </p>
        </Prose>
      </div>
    </>
  );
}

export function SupportPage() {
  return (
    <>
      <PageHead path="/support" eyebrow="Help" title="Support" lede="Email us and a person answers, usually within a day." />
      <div className="wrap narrow-doc">
        <Prose>
          <p>
            Write to <Mail /> about anything: setting up the widget, billing, a bug, or your data. Include your app&rsquo;s name and, for a bug, what you did and what you saw.
          </p>

          <h2>Getting started</h2>
          <p>
            The <a href="/docs">docs</a> cover installing the widget on React, plain websites, React Native, iOS and Android, signed users, theming, integrations and <a href="/docs/private-mode">private mode</a>.
          </p>

          <h2>AI assistants (Claude, ChatGPT)</h2>
          <p>
            Connect with the address <code>https://api.youasked.dev/mcp</code>, sign in to YouAsked and approve the connection. You can see and disconnect every connection under <a href="https://app.youasked.dev/assistants">Agents</a> in the dashboard; disconnecting stops access at once. The <a href="/mcp">MCP page</a> lists what an assistant can and can&rsquo;t do.
          </p>

          <h2>Your data</h2>
          <p>
            Export your requests from the dashboard at any time. To delete your account or the data of someone who used your app, email <Mail />; we delete it within 30 days. See the <a href="/privacy">privacy policy</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}

export function TermsPage() {
  return (
    <>
      <PageHead path="/terms" eyebrow="Legal" title="Terms of service" lede="Last updated 16 November 2026" />
      <div className="wrap narrow-doc">
        <Prose>
          <p>
            These terms cover your use of YouAsked, run by Teo Jun Yong Aden (Aden Teo), trading as YouAsked, Singapore. By creating an account or using the service you agree to them. Contact: <Mail />.
          </p>

          <h2>Subscriptions</h2>
          <p>
            Plans bill monthly or yearly and renew until you cancel, or are paid once as a lifetime licence (below). Cancel any time and the plan runs to the end of the period you paid for. See <a href="/pricing">pricing</a> for plans.
          </p>

          <h2>Money-back guarantee</h2>
          <p>
            Your first payment has a 14-day money-back guarantee. Tell us within 14 days and we refund it.
          </p>

          <h2 id="lifetime">Lifetime licences</h2>
          <p>
            A lifetime licence is a single payment for the Solo or Pro plan for one workspace, for as long as we run the hosted service. It includes the plan&rsquo;s apps, team members and
            features, and every update we make to them. It doesn&rsquo;t include Heard elsewhere, and it can&rsquo;t be moved to another workspace. Fair use applies: it covers
            apps of up to 25,000 people a month each; if an app grows past that, we&rsquo;ll talk with you about a subscription rather than switch anything off. If we ever
            close the hosted service, you get at least 12 months&rsquo; notice and an export of your data, and the server&rsquo;s source is available to run yourself.
          </p>

          <h2>Founding price</h2>
          <p>Founding prices are closed to new subscribers. A workspace that already has one keeps it for as long as its subscription stays active.</p>

          <h2>Acceptable use</h2>
          <p>Don&rsquo;t use YouAsked to send spam or to host or distribute illegal content. We may suspend accounts that do.</p>

          <h2>Your app and its users</h2>
          <p>
            You are responsible for your app&rsquo;s users and for getting any consent you need before sending their data to YouAsked. See the <a href="/privacy">privacy policy</a> for what we handle.
          </p>

          <h2>No warranty and limits</h2>
          <p>
            The service is provided as is, without warranties. Our total liability to you is limited to the fees you paid in the 12 months before the claim.
          </p>

          <h2>Self-hosting</h2>
          <p>
            Running the server yourself is governed by the FSL licence in the{" "}
            <a href="https://github.com/youasked/youasked">repository</a>, not by these terms.
          </p>

          <h2>Governing law</h2>
          <p>These terms are governed by the laws of Singapore.</p>
        </Prose>
      </div>
    </>
  );
}
