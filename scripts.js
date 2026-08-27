"use strict";

let chatbotData = null;

const chatMessages = document.getElementById("chatMessages");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const typing = document.getElementById("typing");
const clearChatButton = document.getElementById("clearChat");
const toast = document.getElementById("toast");

const statusText = document.getElementById("statusText");
const statusSubtext = document.getElementById("statusSubtext");


async function loadChatbotData() {

    try {

        const response = await fetch("./intent.json", {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error(
                `HTTP Error: ${response.status}`
            );
        }

        chatbotData = await response.json();

        if (
            !chatbotData ||
            !Array.isArray(chatbotData.intents) ||
            !Array.isArray(chatbotData.foods)
        ) {
            throw new Error(
                "ساختار intent.json صحیح نیست."
            );
        }

        statusText.textContent = "سیستم فعال است";
        statusSubtext.textContent = "JSON متصل است";

        console.log(
            "FoodBot data loaded successfully."
        );

    } catch (error) {

        console.error(
            "FoodBot loading error:",
            error
        );

        statusText.textContent = "خطا در اتصال";
        statusSubtext.textContent = "intent.json پیدا نشد";

        addMessage(
            "bot",
            "⚠️ فایل intent.json بارگذاری نشد.\n\nلطفاً پروژه را با Local Server اجرا کن؛ مثلاً:\npython -m http.server 8000"
        );

    }
}


function normalizeText(text) {

    return String(text)
        .toLowerCase()

        .replace(/ي/g, "ی")
        .replace(/ى/g, "ی")
        .replace(/ك/g, "ک")

        .replace(/ۀ/g, "ه")
        .replace(/ة/g, "ه")

        .replace(/[ًٌٍَُِّْـ]/g, "")

        .replace(/[؟?!.,،؛:()[\]{}"'`]/g, " ")

        .replace(/\s+/g, " ")

        .trim();
}


function normalizeForMatching(text) {

    return normalizeText(text)
        .replace(/\s+/g, "");
}


function calculateSimilarity(
    userText,
    pattern
) {

    const user = normalizeText(userText);
    const target = normalizeText(pattern);

    if (!user || !target) {
        return 0;
    }

    if (user === target) {
        return 100;
    }

    if (user.includes(target)) {
        return 95;
    }

    const userWords = user.split(" ");
    const targetWords = target.split(" ");

    let matchedWords = 0;

    for (const word of targetWords) {

        if (word.length < 2) {
            continue;
        }

        if (userWords.includes(word)) {
            matchedWords++;
        }

    }

    if (matchedWords === 0) {
        return 0;
    }

    return (
        matchedWords /
        targetWords.length
    ) * 80;
}


function findIntent(userText) {

    let bestIntent = null;
    let bestScore = 0;

    for (const intent of chatbotData.intents) {

        if (!Array.isArray(intent.patterns)) {
            continue;
        }

        for (const pattern of intent.patterns) {

            const score =
                calculateSimilarity(
                    userText,
                    pattern
                );

            if (score > bestScore) {

                bestScore = score;
                bestIntent = intent;

            }

        }

    }

    if (bestScore >= 45) {
        return bestIntent;
    }

    return chatbotData.intents.find(
        intent =>
            intent.tag === "unknown"
    );
}


function getRandomResponse(
    responses
) {

    if (
        !Array.isArray(responses) ||
        responses.length === 0
    ) {
        return "پاسخی برای این پیام وجود ندارد.";
    }

    const index =
        Math.floor(
            Math.random() *
            responses.length
        );

    return responses[index];
}


function extractIngredients(text) {

    const normalizedText =
        normalizeText(text);

    const aliases =
        chatbotData.ingredient_aliases || {};

    const foundIngredients = [];

    const sortedAliases =
        Object.keys(aliases).sort(
            (a, b) =>
                b.length - a.length
        );

    for (const alias of sortedAliases) {

        const normalizedAlias =
            normalizeText(alias);

        if (
            normalizedText.includes(
                normalizedAlias
            )
        ) {

            const ingredient =
                aliases[alias];

            if (
                !foundIngredients.includes(
                    ingredient
                )
            ) {

                foundIngredients.push(
                    ingredient
                );

            }

        }

    }

    return foundIngredients;
}


function findFoodByName(text) {

    const normalizedText =
        normalizeForMatching(text);

    let bestFood = null;
    let bestLength = 0;

    for (const food of chatbotData.foods) {

        const names = [
            food.name,
            ...(food.aliases || [])
        ];

        for (const name of names) {

            const normalizedName =
                normalizeForMatching(name);

            if (
                normalizedName.length > 0 &&
                normalizedText.includes(
                    normalizedName
                ) &&
                normalizedName.length >
                    bestLength
            ) {

                bestFood = food;

                bestLength =
                    normalizedName.length;
            }

        }

    }

    return bestFood;
}


function calculateFoodMatches(
    userIngredients,
    food
) {

    const matched = [];
    const missing = [];

    for (const ingredient of food.ingredients) {

        if (
            userIngredients.includes(
                ingredient
            )
        ) {

            matched.push(ingredient);

        } else {

            missing.push(ingredient);

        }

    }

    return {
        matched,
        missing
    };
}


function getFoodRecommendations(
    userIngredients
) {

    const results =
        chatbotData.foods.map(
            food => {

                const result =
                    calculateFoodMatches(
                        userIngredients,
                        food
                    );

                const percentage =
                    Math.round(
                        (
                            result.matched.length /
                            food.ingredients.length
                        ) * 100
                    );

                return {
                    food,
                    matched: result.matched,
                    missing: result.missing,
                    percentage
                };

            }
        );

    return results
        .filter(
            result =>
                result.matched.length > 0
        )
        .sort(
            (a, b) =>
                b.percentage -
                a.percentage
        )
        .slice(0, 5);
}


function isFoodListQuestion(text) {

    const normalized =
        normalizeText(text);

    const words = [
        "لیست غذا",
        "لیست غذاها",
        "چه غذاهایی",
        "غذاهات",
        "غذاهای موجود",
        "چه غذاهایی داری",
        "food list",
        "show foods"
    ];

    return words.some(
        word =>
            normalized.includes(
                normalizeText(word)
            )
    );
}


function isFoodDetailQuestion(text) {

    const normalized =
        normalizeText(text);

    const words = [
        "درباره",
        "اطلاعات",
        "مواد لازم",
        "چی لازم",
        "زمان پخت",
        "چطور درست",
        "طرز تهیه",
        "ingredients",
        "about"
    ];

    return words.some(
        word =>
            normalized.includes(
                normalizeText(word)
            )
    );
}


function isRecommendationQuestion(text) {

    const normalized =
        normalizeText(text);

    const words = [
        "چی درست کنم",
        "چه غذایی درست کنم",
        "پیشنهاد غذا",
        "غذا پیشنهاد",
        "غذا پیشنهاد بده",
        "غذا پیشنهاد کن",
        "با این مواد",
        "درست کنم",
        "what should i cook",
        "recommend food"
    ];

    return words.some(
        word =>
            normalized.includes(
                normalizeText(word)
            )
    );
}


function createFoodCards(
    results
) {

    const container =
        document.createElement("div");

    container.className =
        "food-results";

    for (const result of results) {

        const card =
            document.createElement("div");

        card.className =
            "food-card";

        const missingText =
            result.missing.length > 0
                ? `مواد کم: ${result.missing.join("، ")}`
                : "همه مواد را داری 🎉";

        card.innerHTML = `
            <div class="food-card-header">

                <span class="food-name">
                    🍽️ ${escapeHTML(result.food.name)}
                </span>

                <span class="match">
                    ${result.percentage}% تطابق
                </span>

            </div>

            <div class="food-description">
                ${escapeHTML(
                    result.food.description
                )}
            </div>

            <div class="food-meta">

                <span>
                    ⏱️ ${escapeHTML(
                        result.food.time
                    )}
                </span>

                <span>
                    📊 ${escapeHTML(
                        result.food.difficulty
                    )}
                </span>

                <span>
                    🥕 ${escapeHTML(
                        missingText
                    )}
                </span>

            </div>
        `;

        container.appendChild(card);
    }

    return container;
}


function createFoodList() {

    const container =
        document.createElement("div");

    container.className =
        "food-results";

    for (const food of chatbotData.foods) {

        const card =
            document.createElement("div");

        card.className =
            "food-card";

        card.innerHTML = `
            <div class="food-card-header">

                <span class="food-name">
                    🍽️ ${escapeHTML(
                        food.name
                    )}
                </span>

                <span class="match">
                    ${escapeHTML(
                        food.time
                    )}
                </span>

            </div>

            <div class="food-description">
                ${escapeHTML(
                    food.description
                )}
            </div>

            <div class="food-meta">

                <span>
                    🥕 ${escapeHTML(
                        food.ingredients.join("، ")
                    )}
                </span>

                <span>
                    📊 ${escapeHTML(
                        food.difficulty
                    )}
                </span>

            </div>
        `;

        container.appendChild(card);
    }

    return container;
}


function createFoodDetails(food) {

    const container =
        document.createElement("div");

    container.className =
        "food-results";

    const card =
        document.createElement("div");

    card.className =
        "food-card";

    card.innerHTML = `
        <div class="food-card-header">

            <span class="food-name">
                🍽️ ${escapeHTML(food.name)}
            </span>

            <span class="match">
                ${escapeHTML(food.time)}
            </span>

        </div>

        <div class="food-description">
            ${escapeHTML(
                food.description
            )}
        </div>

        <div class="food-meta">

            <span>
                🥕 مواد لازم:
                ${escapeHTML(
                    food.ingredients.join("، ")
                )}
            </span>

            <span>
                📊 ${escapeHTML(
                    food.difficulty
                )}
            </span>

        </div>
    `;

    container.appendChild(card);

    return container;
}


function generateResponse(
    userText
) {

    if (!chatbotData) {

        return {
            text:
                "⚠️ اطلاعات چت‌بات هنوز بارگذاری نشده است."
        };

    }

    const ingredients =
        extractIngredients(userText);

    const food =
        findFoodByName(userText);

    if (
        food &&
        isFoodDetailQuestion(userText)
    ) {

        return {
            text:
                `اطلاعات ${food.name} 🍽️`,
            extra:
                createFoodDetails(food)
        };

    }

    if (
        isFoodListQuestion(userText)
    ) {

        const intent =
            chatbotData.intents.find(
                item =>
                    item.tag === "food_list"
            );

        return {
            text:
                getRandomResponse(
                    intent.responses
                ),
            extra:
                createFoodList()
        };

    }

    if (
        ingredients.length > 0
    ) {

        const recommendations =
            getFoodRecommendations(
                ingredients
            );

        if (
            recommendations.length === 0
        ) {

            return {
                text:
                    `برای ${ingredients.join("، ")} غذای مناسبی پیدا نکردم.`
            };

        }

        return {
            text:
                `با ${ingredients.join("، ")} این غذاها مناسب هستند: 🍽️`,
            extra:
                createFoodCards(
                    recommendations
                )
        };

    }

    if (
        isRecommendationQuestion(
            userText
        )
    ) {

        const intent =
            chatbotData.intents.find(
                item =>
                    item.tag ===
                    "food_recommendation"
            );

        return {
            text:
                getRandomResponse(
                    intent.responses
                )
        };

    }

    const intent =
        findIntent(userText);

    return {
        text:
            getRandomResponse(
                intent.responses
            )
    };
}


function addMessage(
    type,
    text,
    extraElement = null
) {

    const message =
        document.createElement("div");

    message.className =
        type === "user"
            ? "message user user-message"
            : "message bot bot-message";

    const avatar =
        document.createElement("div");

    avatar.className =
        "message-avatar";

    avatar.textContent =
        type === "user"
            ? "👤"
            : "🤖";

    const body =
        document.createElement("div");

    body.className =
        "message-body";

    const bubble =
        document.createElement("div");

    bubble.className =
        "message-bubble";

    bubble.textContent = text;

    const time =
        document.createElement("div");

    time.className =
        "message-time";

    time.textContent =
        getCurrentTime();

    body.appendChild(bubble);
    body.appendChild(time);

    if (extraElement) {
        body.appendChild(extraElement);
    }

    message.appendChild(avatar);
    message.appendChild(body);

    chatMessages.appendChild(message);

    scrollToBottom();
}


function getCurrentTime() {

    return new Date().toLocaleTimeString(
        "fa-IR",
        {
            hour: "2-digit",
            minute: "2-digit"
        }
    );
}


function scrollToBottom() {

    requestAnimationFrame(() => {

        chatMessages.scrollTop =
            chatMessages.scrollHeight;

    });
}


function showTyping() {

    typing.classList.add("active");

    scrollToBottom();
}


function hideTyping() {

    typing.classList.remove("active");
}


function processMessage(
    text
) {

    const cleanedText =
        String(text).trim();

    if (!cleanedText) {
        return;
    }

    if (!chatbotData) {

        showToast(
            "intent.json هنوز بارگذاری نشده است."
        );

        return;
    }

    addMessage(
        "user",
        cleanedText
    );

    messageInput.value = "";

    autoResizeTextarea();

    showTyping();

    const delay =
        350 +
        Math.floor(
            Math.random() * 400
        );

    setTimeout(() => {

        hideTyping();

        const response =
            generateResponse(
                cleanedText
            );

        addMessage(
            "bot",
            response.text,
            response.extra || null
        );

    }, delay);
}


function autoResizeTextarea() {

    messageInput.style.height =
        "auto";

    messageInput.style.height =
        Math.min(
            messageInput.scrollHeight,
            130
        ) + "px";
}


function escapeHTML(
    text
) {

    const div =
        document.createElement("div");

    div.textContent =
        String(text);

    return div.innerHTML;
}


function showToast(
    message
) {

    toast.textContent =
        message;

    toast.classList.add("show");

    setTimeout(() => {

        toast.classList.remove(
            "show"
        );

    }, 2500);
}


function clearChat() {

    chatMessages.innerHTML = `
        <div class="welcome" id="welcomeMessage">

            <div class="welcome-icon">
                🍳
            </div>

            <h2>
                سلام! من FoodBot هستم 👋
            </h2>

            <p>
                مواد اولیه‌ای که داری را بنویس
                تا بر اساس اطلاعات موجود در JSON
                غذاهای مناسب را پیشنهاد بدهم.
            </p>

            <div class="quick-actions">

                <button
                    class="quick-btn"
                    data-message="تخم مرغ و گوجه دارم"
                >
                    🥚 تخم مرغ و گوجه
                </button>

                <button
                    class="quick-btn"
                    data-message="عدس و پیاز دارم"
                >
                    🫘 عدس و پیاز
                </button>

                <button
                    class="quick-btn"
                    data-message="چه غذاهایی داری؟"
                >
                    🍽️ لیست غذاها
                </button>

                <button
                    class="quick-btn"
                    data-message="راهنما"
                >
                    ❓ راهنما
                </button>

            </div>

        </div>
    `;

    setupQuickButtons();

    showToast(
        "گفتگو پاک شد"
    );
}


function setupQuickButtons() {

    document
        .querySelectorAll(".quick-btn")
        .forEach(button => {

            button.addEventListener(
                "click",
                () => {

                    processMessage(
                        button.dataset.message
                    );

                }
            );

        });
}


sendButton.addEventListener(
    "click",
    () => {

        processMessage(
            messageInput.value
        );

    }
);


messageInput.addEventListener(
    "keydown",
    event => {

        if (
            event.key === "Enter" &&
            !event.shiftKey
        ) {

            event.preventDefault();

            processMessage(
                messageInput.value
            );

        }

    }
);


messageInput.addEventListener(
    "input",
    autoResizeTextarea
);


clearChatButton.addEventListener(
    "click",
    clearChat
);


setupQuickButtons();


loadChatbotData();