{
  description = "Linux x86_64 build, lint and test shell for klaviyo-expo-plugin";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";

  outputs =
    { nixpkgs, ... }:
    let
      pkgs = nixpkgs.legacyPackages.x86_64-linux;
    in
    {
      devShells.x86_64-linux.default = pkgs.mkShellNoCC {
        packages = with pkgs; [
          curl
          nodejs_22
          unzip
        ];

        shellHook = ''
          export LC_ALL=C.UTF-8
          if [ -d /nix/repos ]; then
            export KLAVIYO_TOOLS_DIR=/nix/mage/tools
            export ANDROID_HOME=/nix/mage/tools/android-sdk
            export GRADLE_USER_HOME=/nix/mage/gradle
            export npm_config_cache=/nix/mage/npm
          fi
          export KLAVIYO_TOOLS_DIR="''${KLAVIYO_TOOLS_DIR:-$HOME/.cache/klaviyo-mobile-tools}"
          export ANDROID_HOME="''${ANDROID_HOME:-$KLAVIYO_TOOLS_DIR/android-sdk}"
          unset ANDROID_SDK_ROOT

          npm_ci_if_changed() (
            cd "$1" &&
              { sha256sum --check --status node_modules/.nix-npm-lock 2>/dev/null ||
                { npm ci --no-audit --no-fund && sha256sum package-lock.json > node_modules/.nix-npm-lock; }; }
          )

          if bash ${./setup-android.sh} "platform-tools" "platforms;android-37.0" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.22.1" &&
            npm_ci_if_changed . >&2 &&
            npm_ci_if_changed example >&2; then
            export JAVA_HOME="$KLAVIYO_TOOLS_DIR/jdk"
            export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
          else
            export NIX_FLAKE_SHELLHOOK_FAILED=1
          fi
          unset -f npm_ci_if_changed
        '';
      };
    };
}
