import "@/renderer/header/header.css";
import { HEADER_FIXTURES, dataSetOf } from "./fixtures";
import { emit, installApi, tellParent } from "./stub-api";

const params = new URLSearchParams(location.search);
const fixture = HEADER_FIXTURES[dataSetOf(params.get("data"))];
const signIn = params.get("window") === "sign-in";

installApi({
  isMac: fixture.isMac,
  handlers: {
    settings: {
      getTransparency: () => Promise.resolve(55),
      getCredits: () => Promise.resolve(fixture.credits),
    },
    auth: {
      getCurrentUser: () =>
        Promise.resolve(
          signIn ? { isLoggedIn: false, currentUser: null } : fixture.user,
        ),
      startWebappAuth: () => new Promise(() => undefined),
      notifyStarted: () => emit({ channel: "auth:notify-started", args: [] }),
    },
    permissions: {
      check: () =>
        Promise.resolve({
          microphone: "granted",
          screen: "granted",
          needsSetup: false,
        }),
    },
    header: {
      resize: ({ width, height }) => {
        tellParent({ kind: "size", width, height });
        return Promise.resolve();
      },
    },
    listen: {
      getStrandedSession: () => Promise.resolve(null),
      isWindowVisible: () => Promise.resolve(true),
    },
  },
});

const [{ HeaderWindow }, { mountWindow }] = await Promise.all([
  import("@/renderer/header/header"),
  import("@/renderer/shared/mount-window"),
]);

mountWindow({ app: <HeaderWindow /> });

if (fixture.listenStatus !== "beforeSession") {
  setTimeout(
    () =>
      emit({
        channel: "listen:change-session-result",
        args: [{ success: true, nextStatus: fixture.listenStatus }],
      }),
    100,
  );
}
