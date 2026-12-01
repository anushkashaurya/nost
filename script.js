const STORAGE_KEY = "capsules";
const DAY_MS = 24 * 60 * 60 * 1000;

const timeButtons = document.querySelectorAll(".time-btn");
const thoughtInput = document.getElementById("thoughtInput");
const sealButton = document.getElementById("sealBtn");
const statusMessage = document.getElementById("statusMessage");
const capsulesContainer = document.getElementById("capsulesContainer");

const openedCapsules = new Set();
const dateFormatter = new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric"
});

let selectedDays = null;
let refreshTimer;

timeButtons.forEach((button) => {
    button.addEventListener("click", () => {
        selectedDays = Number(button.dataset.days);

        timeButtons.forEach((option) => {
            option.setAttribute("aria-pressed", String(option === button));
        });

        statusMessage.textContent = "";
    });
});

sealButton.addEventListener("click", () => {
    const thought = thoughtInput.value.trim();

    if (!thought) {
        statusMessage.textContent = "Write something first 🤍";
        thoughtInput.focus();
        return;
    }

    if (selectedDays === null) {
        statusMessage.textContent = "Choose when you want this thought to return ✨";
        timeButtons[0].focus();
        return;
    }

    const now = Date.now();
    const capsule = {
        id: now,
        thought,
        createdDate: new Date(now).toISOString(),
        unlockDate: new Date(now + selectedDays * DAY_MS).toISOString()
    };

    let capsules;

    try {
        capsules = loadCapsules();

        // Older saved thoughts also use numeric IDs.
        while (capsules.some((savedCapsule) => savedCapsule.id === capsule.id)) {
            capsule.id += 1;
        }

        capsules.push(capsule);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(capsules));
    } catch {
        statusMessage.textContent = "Your thought couldn’t be saved. Your draft is still here.";
        return;
    }

    thoughtInput.value = "";
    selectedDays = null;

    timeButtons.forEach((button) => {
        button.setAttribute("aria-pressed", "false");
    });

    statusMessage.textContent = "Your thought has been sealed 💌";
    displayCapsules(capsules);
});

function loadCapsules() {
    const saved = localStorage.getItem(STORAGE_KEY);
    const capsules = saved === null ? [] : JSON.parse(saved);

    if (!Array.isArray(capsules)) {
        throw new Error("Invalid capsule list");
    }

    return capsules;
}

function refreshCapsules() {
    try {
        displayCapsules(loadCapsules());
    } catch {
        clearTimeout(refreshTimer);
        capsulesContainer.replaceChildren(
            createElement("p", "empty-message", "Your saved thoughts couldn’t be loaded.")
        );
    }
}

function displayCapsules(capsules) {
    clearTimeout(refreshTimer);

    if (capsules.length === 0) {
        capsulesContainer.replaceChildren(
            createElement(
                "p",
                "empty-message",
                "No thoughts yet. Leave something for your future self 🤍"
            )
        );
        return;
    }

    const now = Date.now();
    const cards = document.createDocumentFragment();
    let nextRefresh = Infinity;

    capsules.forEach((capsule) => {
        const card = createElement("div", "capsule");
        const remaining = Date.parse(capsule.unlockDate) - now;

        if (remaining > 0) {
            const daysLeft = Math.ceil(remaining / DAY_MS);
            const unit = daysLeft === 1 ? "day" : "days";
            const info = createElement("div", "capsule-info");

            info.append(
                createElement("h3", "", "🔒 Thought resting"),
                createElement("p", "", `Opens in ${daysLeft} ${unit}`)
            );
            card.append(info, createElement("span", "", "🌙"));

            const timeToNextChange = remaining - (daysLeft - 1) * DAY_MS;
            nextRefresh = Math.min(nextRefresh, timeToNextChange);
        } else if (remaining <= 0 && openedCapsules.has(capsule.id)) {
            showThought(card, capsule);
        } else if (remaining <= 0) {
            showOpenButton(card, capsule);
        } else {
            card.append(createElement("p", "", "This thought’s unlock date is unavailable."));
        }

        addDeleteButton(card, capsule);
        cards.append(card);
    });

    capsulesContainer.replaceChildren(cards);

    if (Number.isFinite(nextRefresh)) {
        refreshTimer = setTimeout(refreshCapsules, nextRefresh);
    }
}

function showOpenButton(card, capsule) {
    const info = createElement("div", "capsule-info");
    const button = createElement("button", "open-btn", "Open thought");
    button.type = "button";

    button.addEventListener("click", () => {
        if (Date.now() < Date.parse(capsule.unlockDate)) {
            refreshCapsules();
            return;
        }

        openedCapsules.add(capsule.id);

        const heading = showThought(card, capsule);
        addDeleteButton(card, capsule);
        heading.tabIndex = -1;
        heading.focus();
    });

    info.append(
        createElement("h3", "", "💌 Something from your past"),
        createElement("p", "", "A thought is waiting for you."),
        button
    );
    card.append(info, createElement("span", "", "✨"));
}

function showThought(card, capsule) {
    const icon = createElement("div", "opening-icon", "💌");
    icon.setAttribute("aria-hidden", "true");

    const heading = createElement("h3", "", "A thought from your past");
    const thought = createElement("p", "thought-text", `“${capsule.thought}”`);
    const writtenDate = new Date(capsule.createdDate);

    card.classList.add("opened");
    card.replaceChildren(icon, heading, thought);

    if (Number.isFinite(writtenDate.getTime())) {
        card.append(
            createElement("p", "thought-date", `Written ${dateFormatter.format(writtenDate)}`)
        );
    }

    return heading;
}

function addDeleteButton(card, capsule) {
    const button = createElement("button", "delete-btn", "Delete thought");
    button.type = "button";

    button.addEventListener("click", () => {
        if (!window.confirm("Permanently delete this thought?")) {
            return;
        }

        let remainingCapsules;

        try {
            // Read the latest saved list before removing the selected thought.
            remainingCapsules = loadCapsules().filter(
                (savedCapsule) => savedCapsule.id !== capsule.id
            );

            localStorage.setItem(STORAGE_KEY, JSON.stringify(remainingCapsules));
        } catch {
            statusMessage.textContent = "Your thought couldn’t be deleted. Please try again.";
            return;
        }

        openedCapsules.delete(capsule.id);
        displayCapsules(remainingCapsules);
        statusMessage.textContent = "Thought deleted.";
        sealButton.focus();
    });

    const buttonContainer = card.querySelector(".capsule-info") ?? card;
    buttonContainer.append(button);
}

function createElement(tagName, className, text) {
    const element = document.createElement(tagName);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        refreshCapsules();
    }
});

window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) {
        refreshCapsules();
    }
});

refreshCapsules();