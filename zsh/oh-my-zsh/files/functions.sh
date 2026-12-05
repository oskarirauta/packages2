oh-my-zsh() {

	[ -n "$ZSH" ] && {

		[ "$TERM" = "screen" ] ||
			echo oh-my-zsh is already enabled

	} || {

		[[ -n "$SSH_TTY" && "$TERM" == (screen|xterm-256color|xterm-ghostty) ]] && {

			export ZSH="/usr/share/oh-my-zsh"
			# Keep per-user caches out of the package-owned shared tree.
			export ZSH_CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/oh-my-zsh"
			# The shared tree is owned and versioned by APK; never contact upstream
			# or attempt an in-place update from an interactive shell.
			export DISABLE_AUTO_UPDATE=true
			[ -z "$ZSH_THEME" ] &&
				ZSH_THEME="robbyrussell"
			[ -z "$plugins" ] &&
				plugins=()

			zstyle ':omz:update' mode disabled

			source "$ZSH/oh-my-zsh.sh"

			# The APK deliberately omits Git metadata and upstream update tools.
			# Route manual updates through the package manager as well.
			_omz::update() {
				print -u2 -- "Oh My Zsh is managed by APK; run 'apk upgrade oh-my-zsh'."
				return 1
			}
		}
	}

	unset -f oh-my-zsh
}
