# Hotel Reservation System --- Project Plan

> **Document purpose:** Master implementation plan for the Hotel
> Reservation System.\
> **Architecture basis:** The supplied *Hotel Reservation System
> Software Architecture* image and the 56 role-based/system user stories
> supplied with the project.\
> **Document status:** Baseline plan --- implementation details and
> policy decisions marked **TBD** must be confirmed before the related
> feature is finalized.

------------------------------------------------------------------------

## 1. Project Overview

### 1.1 Project vision

Develop a web-based Hotel Reservation System that allows guests to
search for rooms, reserve rooms and pay online, while enabling
receptionists to manage hotel stays and administrators to manage hotel
configuration and operations.

The system must protect reservation integrity, prevent overlapping
bookings for the same room, securely process payments, and automate
time-based tasks such as hold expiry, reminders, no-show processing and
email delivery.

### 1.2 Project objectives

1.  Provide a unified web application for guests and hotel staff.
2.  Support room search, pricing, reservation, payment, cancellation and
    modification.
3.  Prevent double bookings, including concurrent booking attempts.
4.  Support receptionist workflows: walk-in and telephone reservations,
    check-in, charges, payments and checkout.
5.  Provide administrator functions for rooms, room types, amenities,
    photos, rates, staff and reports.
6.  Secure user sessions and enforce role-based permissions.
7.  Integrate Stripe for online payments and refunds.
8.  Run scheduled background jobs for holds, reminders, no-shows and
    queued emails.
9.  Maintain audit records for important business and financial
    operations.
10. Provide automated testing, deployment, monitoring and database
    backup processes.

### 1.3 Project scope

**In scope**

-   Guest, Receptionist and Administrator roles.
-   React web application.
-   Node.js and Express REST API.
-   Modular monolithic backend.
-   PostgreSQL database accessed through Prisma ORM.
-   Authentication, refresh-token rotation and role-based access
    control.
-   Room and room-type management.
-   Availability search and pricing.
-   Booking holds and reservation lifecycle.
-   Stripe Checkout and verified webhook processing.
-   Desk payments, refunds and payment records.
-   Check-in, extra charges, final bill and checkout.
-   Email notifications and scheduled jobs.
-   Reports, audit logging, testing, deployment and monitoring.

**Out of scope for the baseline release**

-   Offline operation.
-   A microservices architecture.
-   A separate housekeeping user role.
-   A separate manager role.
-   A confirmed Redis caching layer.
-   A confirmed RabbitMQ message broker.
-   Multiple hotel/property management.
-   Native mobile applications.

These items may be considered in later versions but are not part of the
supplied baseline architecture.

------------------------------------------------------------------------

## 2. Architecture Baseline

### 2.1 Architecture style

The application uses a **three-tier modular monolithic architecture**:

1.  **Presentation layer:** React web application.
2.  **Application layer:** Node.js and Express API, containing business
    modules.
3.  **Data layer:** PostgreSQL, accessed through Prisma ORM.

A separate background-worker process is built from the same backend
codebase. It executes scheduled jobs and uses the same application
services and database.

The modules are logically separated inside one application. They are not
independently deployed microservices.

### 2.2 Technology stack

  -----------------------------------------------------------------------
  Area                    Technology              Responsibility
  ----------------------- ----------------------- -----------------------
  Frontend                React                   Guest and staff web
                                                  interfaces

  Backend runtime         Node.js                 Executes backend
                                                  application

  API framework           Express.js              REST endpoints and
                                                  middleware

  ORM                     Prisma                  Database access and
                                                  migrations

  Database                PostgreSQL              Persistent application
                                                  data and integrity
                                                  constraints

  Authentication          JWT access token and    Authenticated sessions
                          refresh token           

  Password security       Argon2                  Password hashing

  Request validation      Zod                     Validates incoming
                                                  request data

  Payment                 Stripe                  Online checkout and
                                                  refunds

  Email                   Email provider (TBD)    Transactional email
                                                  delivery

  Room photo storage      File/object storage     Room photographs
                          provider (TBD)          

  Containers              Docker and Docker       Application packaging
                          Compose                 and deployment

  CI/CD                   GitHub Actions          Test, build, migration
                                                  and deployment pipeline

  Metrics                 Prometheus              System and application
                                                  metrics

  Dashboards              Grafana                 Monitoring dashboards

  Logs                    Loki                    Centralized log
                                                  collection
  -----------------------------------------------------------------------

**Architecture constraint:** Redis and RabbitMQ are not included in the
confirmed baseline. Do not add them to implementation or diagrams as
existing dependencies unless the project scope is formally changed.

### 2.3 High-level architecture diagram

![Hotel Reservation System Architecture](Hotel%20Reservation%20System%20Architecture.svg)

``` mermaid
flowchart TB
    subgraph USERS["Users"]
        G["Guest"]
        R["Receptionist"]
        A["Administrator"]
    end

    subgraph PRESENTATION["Presentation Layer"]
        REACT["React Web Application"]
        GUI["Guest Interface"]
        RUI["Receptionist Interface"]
        AUI["Administrator Interface"]
        REACT --> GUI
        REACT --> RUI
        REACT --> AUI
    end

    subgraph APPLICATION["Application Layer — Node.js / Express"]
        API["REST API / Middleware"]
        AUTH["Authentication and RBAC"]
        ROOMS["Rooms"]
        PRICING["Pricing"]
        AVAIL["Availability"]
        BOOKINGS["Bookings"]
        PAYMENTS["Payments"]
        STAYS["Stays"]
        NOTIFICATIONS["Notifications"]
        REPORTS["Reports"]
        AUDIT["Shared Audit Logging"]

        API --> AUTH
        API --> ROOMS
        API --> PRICING
        API --> AVAIL
        API --> BOOKINGS
        API --> PAYMENTS
        API --> STAYS
        API --> NOTIFICATIONS
        API --> REPORTS
        BOOKINGS --> AUDIT
        PAYMENTS --> AUDIT
        STAYS --> AUDIT
    end

    subgraph DATA["Database Layer"]
        PRISMA["Prisma ORM"]
        PG[("PostgreSQL")]
        PRISMA --> PG
    end

    subgraph EXTERNAL["External Services"]
        STRIPE["Stripe"]
        EMAIL["Email Provider"]
        STORAGE["Room Photo Storage"]
    end

    subgraph WORKER["Background Worker"]
        HOLD["Hold Expiry — 10 min"]
        NOSHOW["No-show Processing"]
        OUTBOX["Email Outbox"]
        REMIND["Daily Reminders"]
    end

    G --> REACT
    R --> REACT
    A --> REACT
    REACT -->|"HTTPS / JSON"| API
    APPLICATION --> PRISMA
    PAYMENTS <--> STRIPE
    NOTIFICATIONS <--> EMAIL
    ROOMS <--> STORAGE
    WORKER <--> PG
```

### 2.4 Request processing pattern

``` mermaid
flowchart TD
    REQ["HTTP Request"] --> MW["Express Middleware"]
    MW --> AUTH["Authentication"]
    AUTH --> RBAC["Role and Ownership Authorization"]
    RBAC --> VALID["Zod Validation"]
    VALID --> ROUTE["Route"]
    ROUTE --> CTRL["Controller"]
    CTRL --> SERVICE["Service / Business Logic"]
    SERVICE --> ORM["Prisma ORM"]
    ORM --> DB[("PostgreSQL")]
    DB --> ORM
    ORM --> SERVICE
    SERVICE --> CTRL
    CTRL --> RESP["JSON HTTP Response"]
```

**Layer responsibilities**

-   Middleware: common request processing, authentication,
    authorization, rate limiting and error handling.
-   Routes: endpoint definitions and middleware/controller mapping.
-   Controllers: translate HTTP requests into service calls and format
    responses.
-   Services: implement business rules and coordinate modules.
-   Prisma: execute database operations and transactions.
-   PostgreSQL: persist data and enforce database-level integrity.

Business rules must be implemented in services, not duplicated in
controllers or frontend components.

------------------------------------------------------------------------

## 3. User Roles and Authorization

### 3.1 Guest

A guest can:

-   Register and log in.
-   Search available rooms.
-   View room details, amenities, photos and prices.
-   Create a booking and temporarily hold a selected room.
-   Complete online payment through Stripe.
-   View their own booking details and history.
-   Modify or cancel their own bookings.
-   View a cancellation refund quote.
-   Receive booking-related email notifications.

### 3.2 Receptionist

A receptionist can:

-   Log in to the staff interface.
-   View and manage reservations.
-   Create walk-in and telephone bookings.
-   Modify and cancel bookings.
-   View refund quotes.
-   Record desk payments.
-   Check guests in and change room assignments when appropriate.
-   Add extra charges.
-   View final bills and record outstanding payments.
-   Check guests out.
-   Update room cleaning status.

### 3.3 Administrator

An administrator can:

-   Log in to the administration interface.
-   Manage room types and rooms.
-   Manage room amenities and room photos.
-   Manage base, seasonal and weekend rates.
-   Manage taxes, pricing rules and refund rules.
-   Create and manage staff accounts.
-   View reports and dashboard information.

### 3.4 Role permission matrix

  Capability                    Guest         Receptionist          Administrator
  ----------------------------- ------------- --------------------- ---------------
  Search room availability      Yes           Yes                   Not specified
  Create booking                Own booking   Yes                   Not specified
  Online Stripe checkout        Own booking   Not specified         Not specified
  View booking                  Own booking   Manage reservations   Not specified
  Modify booking                Own booking   Yes                   Not specified
  Cancel booking                Own booking   Yes                   Not specified
  View refund quote             Own booking   Yes                   Not specified
  Record desk payment           No            Yes                   Not specified
  Check-in / checkout           No            Yes                   Not specified
  Add stay charges              No            Yes                   Not specified
  Update cleaning status        No            Yes                   Not specified
  Manage rooms and room types   No            No                    Yes
  Manage rates and policies     No            No                    Yes
  Manage staff                  No            No                    Yes
  View reports/dashboard        No            No                    Yes

**Authorization requirements**

-   Authentication must be checked on protected endpoints.
-   Role permissions must be enforced by the backend.
-   Guest ownership must be verified for guest booking operations.
-   A frontend route guard is a usability measure only; it is not a
    substitute for backend authorization.
-   Do not grant permissions that are not listed in the approved role
    policy.

------------------------------------------------------------------------

## 4. Functional Modules

### 4.1 Authentication Module

**Responsibilities**

-   Guest registration.
-   Login and credential verification.
-   Access-token issuance.
-   Refresh-token creation, storage, validation and rotation.
-   Logout/session invalidation, according to the selected token policy.
-   Role identification.

**Main data:** `Users`, `RefreshTokens`.

### 4.2 Users Module

**Responsibilities**

-   Guest profile data.
-   Staff account data.
-   Staff account creation and management by administrators.
-   User lookup for authorized application workflows.

**Main data:** `Users`.

### 4.3 Rooms Module

**Responsibilities**

-   Room type management.
-   Individual room management.
-   Room amenities.
-   Room photos and storage references.
-   Room cleaning status.
-   Room details shown in search and booking interfaces.

**Main data:** `RoomTypes`, `Rooms`, `Amenities`, `RoomPhotos`.

### 4.4 Pricing Module

**Responsibilities**

-   Base rates.
-   Weekend rates.
-   Seasonal rates.
-   Taxes and pricing rules.
-   Refund policy calculations.
-   Booking price snapshots.

**Main data:** `Rates` and booking price snapshot fields.

### 4.5 Availability Module

**Responsibilities**

-   Accept check-in and check-out dates and search criteria.
-   Read rooms and active bookings.
-   Identify rooms without overlapping active bookings.
-   Return availability information.
-   Obtain calculated prices from the Pricing service.

The availability search is not itself a reservation. The final booking
operation must revalidate availability transactionally.

### 4.6 Bookings Module

**Responsibilities**

-   Create temporary room holds.
-   Create and manage reservations.
-   Modify bookings.
-   Cancel bookings.
-   Maintain booking status history.
-   Coordinate availability and pricing validation.
-   Coordinate payment and notification operations.

**Main data:** `Bookings`, `BookingStatusHistory`.

### 4.7 Payments Module

**Responsibilities**

-   Create Stripe Checkout Sessions.
-   Verify Stripe webhook signatures.
-   Process successful and failed payment results.
-   Record desk payments.
-   Prevent duplicate webhook/payment processing.
-   Process refunds.
-   Track payment and refund states.

**Main data:** `Payments`, `Refunds`, `WebhookEvents`.

### 4.8 Stays Module

**Responsibilities**

-   Check in guests.
-   Validate and change room assignment at check-in.
-   Record additional charges.
-   Calculate final bill.
-   Record outstanding payments through the payment workflow.
-   Enforce checkout balance rules.
-   Complete checkout.

**Main data:** `Charges`, `Bookings`, `Payments`.

### 4.9 Notifications Module

**Responsibilities**

-   Create notification records.
-   Queue transactional email.
-   Send queued messages through the configured email provider.
-   Retry failed email delivery.
-   Provide in-app staff alerts where implemented.

**Main data:** `Notifications`.

### 4.10 Reports Module

**Responsibilities**

-   Provide administrator dashboard data.
-   Provide hotel reports.
-   Read data across the relevant modules.
-   Avoid changing operational booking/payment records during report
    generation.

### 4.11 Shared Audit Logging

**Responsibilities**

-   Record important booking changes.
-   Record rate and policy changes.
-   Record payment and refund activities.
-   Record relevant administrative actions.
-   Preserve actor, action, target, timestamp and appropriate change
    context.

**Main data:** `AuditLogs`.

------------------------------------------------------------------------

## 5. Complete User Story Backlog

The following 56 user stories are the project baseline. Their IDs must
remain stable in requirements, development tasks and test cases.

### 5.1 Guest --- US-001 to US-014

The Guest is a customer who uses the system to search for rooms, make
reservations, manage bookings and complete payments.

  -----------------------------------------------------------------------
  ID                                  User story
  ----------------------------------- -----------------------------------
  US-001                              As a Guest, I want to register an
                                      account so that I can access the
                                      hotel reservation system.

  US-002                              As a Guest, I want to log in so
                                      that I can access my account.

  US-003                              As a Guest, I want to search for
                                      available rooms so that I can find
                                      suitable accommodation.

  US-004                              As a Guest, I want to view room
                                      details so that I can understand
                                      the facilities and features of a
                                      room.

  US-005                              As a Guest, I want to view room
                                      prices so that I can understand the
                                      cost of my stay.

  US-006                              As a Guest, I want to create a
                                      booking so that I can reserve a
                                      room.

  US-007                              As a Guest, I want to temporarily
                                      hold a selected room so that
                                      another guest cannot reserve it
                                      while I complete my booking.

  US-008                              As a Guest, I want to complete
                                      payment through Stripe so that I
                                      can confirm my reservation.

  US-009                              As a Guest, I want to view my
                                      booking details so that I can check
                                      my reservation information.

  US-010                              As a Guest, I want to modify my
                                      booking so that I can change my
                                      reservation details.

  US-011                              As a Guest, I want to view my
                                      cancellation refund quote so that I
                                      can understand the refund amount
                                      before cancelling.

  US-012                              As a Guest, I want to cancel my
                                      booking so that I can cancel a
                                      reservation I no longer need.

  US-013                              As a Guest, I want to receive
                                      booking-related email notifications
                                      so that I can stay informed about
                                      my reservation.

  US-014                              As a Guest, I want to view my
                                      booking history so that I can
                                      review my previous reservations.
  -----------------------------------------------------------------------

### 5.2 Receptionist --- US-015 to US-029

The Receptionist manages hotel reservations and handles guest arrivals,
payments, additional charges and checkouts.

  -----------------------------------------------------------------------
  ID                                  User story
  ----------------------------------- -----------------------------------
  US-015                              As a Receptionist, I want to log in
                                      so that I can access receptionist
                                      functions.

  US-016                              As a Receptionist, I want to view
                                      reservations so that I can manage
                                      guest bookings.

  US-017                              As a Receptionist, I want to create
                                      a booking for a walk-in guest so
                                      that the guest can reserve a room
                                      directly at the hotel.

  US-018                              As a Receptionist, I want to create
                                      a booking for a guest over the
                                      phone so that I can handle phone
                                      reservations.

  US-019                              As a Receptionist, I want to modify
                                      a booking so that I can update
                                      reservation details when requested
                                      by a guest.

  US-020                              As a Receptionist, I want to cancel
                                      a booking so that I can handle
                                      guest cancellation requests.

  US-021                              As a Receptionist, I want to view a
                                      booking's refund quote so that I
                                      can inform the guest about the
                                      applicable refund.

  US-022                              As a Receptionist, I want to record
                                      desk payments so that I can confirm
                                      reservations paid directly at the
                                      hotel.

  US-023                              As a Receptionist, I want to check
                                      in guests so that I can record
                                      their arrival at the hotel.

  US-024                              As a Receptionist, I want to assign
                                      or change a room during check-in so
                                      that I can accommodate the guest
                                      appropriately.

  US-025                              As a Receptionist, I want to add
                                      extra charges to a guest's stay so
                                      that additional services are
                                      included in the final bill.

  US-026                              As a Receptionist, I want to view
                                      the guest's final bill so that I
                                      can verify the total amount due.

  US-027                              As a Receptionist, I want to record
                                      outstanding payments so that I can
                                      settle the guest's account.

  US-028                              As a Receptionist, I want to check
                                      out guests so that I can complete
                                      their stay.

  US-029                              As a Receptionist, I want to update
                                      a room's cleaning status so that
                                      the room's availability information
                                      remains accurate.
  -----------------------------------------------------------------------

### 5.3 Administrator --- US-030 to US-043

The Administrator manages hotel configuration, staff accounts, room
information, pricing and reports.

  -----------------------------------------------------------------------
  ID                                  User story
  ----------------------------------- -----------------------------------
  US-030                              As an Administrator, I want to log
                                      in so that I can access
                                      administrative functions.

  US-031                              As an Administrator, I want to
                                      manage room types so that the hotel
                                      can maintain its room categories.

  US-032                              As an Administrator, I want to add
                                      rooms so that new rooms can be
                                      included in the reservation system.

  US-033                              As an Administrator, I want to
                                      update room details so that room
                                      information remains accurate.

  US-034                              As an Administrator, I want to
                                      manage room amenities so that
                                      guests can view available
                                      facilities.

  US-035                              As an Administrator, I want to
                                      manage room photos so that guests
                                      can view room images.

  US-036                              As an Administrator, I want to
                                      manage room rates so that
                                      accommodation prices can be
                                      maintained.

  US-037                              As an Administrator, I want to
                                      configure seasonal rates so that
                                      room prices can change according to
                                      different seasons.

  US-038                              As an Administrator, I want to
                                      configure weekend rates so that
                                      weekend pricing can be managed.

  US-039                              As an Administrator, I want to
                                      manage tax and pricing rules so
                                      that booking costs are calculated
                                      correctly.

  US-040                              As an Administrator, I want to
                                      manage refund rules so that
                                      cancellation refunds follow hotel
                                      policies.

  US-041                              As an Administrator, I want to
                                      create and manage staff accounts so
                                      that employees can access the
                                      system according to their roles.

  US-042                              As an Administrator, I want to view
                                      hotel reports so that I can monitor
                                      hotel operations.

  US-043                              As an Administrator, I want to view
                                      dashboard information so that I can
                                      understand the hotel's overall
                                      performance.
  -----------------------------------------------------------------------

### 5.4 System --- US-044 to US-056

These stories represent automated system responsibilities.

  -----------------------------------------------------------------------
  ID                                  System user story
  ----------------------------------- -----------------------------------
  US-044                              As the System, I want to prevent
                                      double bookings so that the same
                                      room cannot be reserved by multiple
                                      guests for overlapping dates.

  US-045                              As the System, I want to
                                      automatically expire temporary room
                                      holds so that rooms are released
                                      when guests fail to complete their
                                      reservations within the allowed
                                      time.

  US-046                              As the System, I want to verify
                                      Stripe webhook events so that
                                      bookings are confirmed only after
                                      verified payment events.

  US-047                              As the System, I want to prevent
                                      duplicate payment processing so
                                      that repeated payment notifications
                                      do not cause duplicate transactions
                                      or booking confirmations.

  US-048                              As the System, I want to store
                                      booking price snapshots so that
                                      confirmed booking prices remain
                                      unchanged when hotel rates are
                                      updated.

  US-049                              As the System, I want to calculate
                                      booking prices, taxes and refunds
                                      correctly so that guests are
                                      charged or refunded according to
                                      the applicable pricing rules.

  US-050                              As the System, I want to calculate
                                      the final checkout balance so that
                                      all room charges, taxes, extra
                                      charges and payments are included.

  US-051                              As the System, I want to prevent
                                      checkout when an outstanding
                                      balance exists so that guests
                                      settle their accounts before
                                      leaving.

  US-052                              As the System, I want to queue and
                                      send email notifications so that
                                      guests and staff receive important
                                      reservation updates.

  US-053                              As the System, I want to
                                      automatically send arrival
                                      reminders so that guests are
                                      informed about their upcoming
                                      stays.

  US-054                              As the System, I want to identify
                                      and process no-show bookings so
                                      that reservations are updated when
                                      guests fail to arrive.

  US-055                              As the System, I want to maintain
                                      audit logs so that important
                                      administrative, booking and payment
                                      activities can be tracked.

  US-056                              As the System, I want to rotate and
                                      validate refresh tokens so that
                                      user sessions remain secure.
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 6. Core Business Workflows

### 6.1 Registration and login

``` mermaid
sequenceDiagram
    actor User
    participant UI as React
    participant API as Express API
    participant Auth as Authentication Service
    participant DB as PostgreSQL

    User->>UI: Submit registration details
    UI->>API: POST /auth/register
    API->>Auth: Validate registration
    Auth->>Auth: Hash password with Argon2
    Auth->>DB: Create user
    DB-->>Auth: User created
    Auth-->>UI: Registration result

    User->>UI: Submit login credentials
    UI->>API: POST /auth/login
    API->>Auth: Verify credentials
    Auth->>DB: Read user and token data
    DB-->>Auth: User record
    Auth->>Auth: Verify password and issue tokens
    Auth-->>UI: Short-lived access token
    Auth-->>UI: Secure HTTP-only refresh cookie
```

### 6.2 Room search and availability

``` mermaid
sequenceDiagram
    actor Guest
    participant UI as React
    participant API as Express
    participant Availability
    participant Pricing
    participant DB as PostgreSQL

    Guest->>UI: Enter stay dates and search
    UI->>API: GET /availability
    API->>Availability: Search request
    Availability->>DB: Read rooms and active bookings
    DB-->>Availability: Room and booking records
    Availability->>Pricing: Calculate applicable prices
    Pricing-->>Availability: Price results
    Availability-->>API: Available rooms and prices
    API-->>UI: JSON search results
    UI-->>Guest: Display rooms
```

### 6.3 Online booking and Stripe payment

``` mermaid
sequenceDiagram
    actor Guest
    participant UI as React
    participant API as Express
    participant Booking as Booking Service
    participant DB as PostgreSQL
    participant Payment as Payment Service
    participant Stripe

    Guest->>UI: Select room and dates
    UI->>API: POST /bookings
    API->>Booking: Create hold
    Booking->>DB: Transaction and overlap validation
    DB-->>Booking: Hold saved
    Booking-->>UI: HELD booking

    UI->>API: Request Checkout Session
    API->>Payment: Create Checkout Session
    Payment->>Stripe: Create session
    Stripe-->>UI: Checkout URL
    Guest->>Stripe: Complete payment

    Stripe->>API: Signed webhook event
    API->>Payment: Verify signature
    Payment->>DB: Check event idempotency
    Payment->>DB: Save payment and confirm booking
    DB-->>Payment: Transaction committed
    Payment-->>Stripe: Acknowledge event
```

**Payment rules**

-   A booking is held for 10 minutes.
-   The browser return URL is not proof of payment.
-   Only a verified Stripe webhook/payment result can confirm an online
    booking.
-   Stripe event IDs must be stored and processed idempotently.
-   Late payment after hold expiry requires a fresh availability check.
    If the room is unavailable, the documented policy is to issue a full
    refund and notify the guest.
-   Stripe Checkout's minimum expiry behavior must be reconciled with
    the application's 10-minute hold: the worker releases the room at
    the 10-minute application deadline and requests expiry of the Stripe
    session where supported. The system must not assume that Stripe
    itself expires the session at 10 minutes.

### 6.4 Hold expiry

``` mermaid
flowchart TD
    START["Worker runs every minute"] --> FIND["Find expired HELD bookings"]
    FIND --> CHECK{"Expired hold found?"}
    CHECK -->|No| END["Finish this run"]
    CHECK -->|Yes| STRIPE["Request Stripe session expiry where applicable"]
    STRIPE --> TX["Transactionally update hold status"]
    TX --> RELEASE["Release room from active reservation set"]
    RELEASE --> AUDIT["Record relevant audit/history data"]
    AUDIT --> NEXT["Process next expired hold"]
    NEXT --> FIND
```

### 6.5 Cancellation and refund

``` mermaid
flowchart TD
    A["Guest or receptionist requests cancellation"] --> B["Verify role and booking ownership"]
    B --> C["Calculate refund quote"]
    C --> D["Display quote"]
    D --> E["Guest confirms / receptionist proceeds"]
    E --> F["Recalculate refund on server"]
    F --> G["Apply cancellation policy"]
    G --> H["Create refund operation when applicable"]
    H --> I["Update booking and refund records"]
    I --> J["Write audit and status history"]
    J --> K["Queue notification"]
```

### 6.6 Booking modification

1.  Authenticate the guest or receptionist and authorize the operation.
2.  Retrieve the booking and verify its current state.
3.  Recheck room availability for the requested dates/room.
4.  Recalculate the price using current applicable rules.
5.  Perform availability and booking updates in one database
    transaction.
6.  Calculate any amount to charge or refund.
7.  Record the change in booking history and audit logs.
8.  Queue the relevant notification.

### 6.7 Receptionist walk-in and telephone booking

``` mermaid
flowchart TD
    A["Receptionist logs in"] --> B["Search availability"]
    B --> C["Enter guest and stay details"]
    C --> D["Validate dates, room and price"]
    D --> E["Create booking transactionally"]
    E --> F["Record desk payment"]
    F --> G["Confirm booking"]
    G --> H["Queue booking notification"]
```

### 6.8 Check-in and room reassignment

``` mermaid
flowchart TD
    A["Receptionist opens reservation"] --> B["Verify booking and eligibility"]
    B --> C{"Eligible for check-in?"}
    C -->|No| D["Reject and show reason"]
    C -->|Yes| E["Check assigned room"]
    E --> F{"Room change required?"}
    F -->|No| H["Proceed with check-in"]
    F -->|Yes| G["Select replacement room"]
    G --> I["Validate replacement room and date range"]
    I --> H
    H --> J["Update booking to CHECKED_IN"]
    J --> K["Write status history and audit record"]
    K --> L["Queue notification if required"]
```

### 6.9 Extra charges and checkout

``` mermaid
flowchart TD
    A["Receptionist opens active stay"] --> B["Add extra charges"]
    B --> C["Calculate room charges and taxes"]
    C --> D["Add extra charges"]
    D --> E["Subtract net payments"]
    E --> F["Calculate outstanding balance"]
    F --> G{"Balance equals zero?"}
    G -->|No| H["Block checkout and collect payment"]
    H --> E
    G -->|Yes| I["Complete checkout"]
    I --> J["Update booking status"]
    J --> K["Write history and audit record"]
    K --> L["Queue checkout notification"]
```

Formula:

`Final Balance = Room Charges + Taxes + Extra Charges - Net Amount Paid`

Checkout is blocked unless the outstanding balance is zero, subject to
the approved financial rules.

------------------------------------------------------------------------

## 7. Database Design

### 7.1 Database entities

  -----------------------------------------------------------------------
  Table                               Main responsibility
  ----------------------------------- -----------------------------------
  `Users`                             Guest and staff accounts, roles and
                                      profile data

  `RefreshTokens`                     Refresh-token records, expiry and
                                      rotation/revocation state

  `RoomTypes`                         Room categories and descriptions

  `Rooms`                             Physical rooms, room type and
                                      cleaning status

  `Amenities`                         Amenity catalogue

  `RoomPhotos`                        Room photo references and metadata

  `Rates`                             Base, weekend and seasonal rates
                                      and relevant pricing configuration

  `Bookings`                          Guest, room, dates, status and
                                      price snapshots

  `BookingStatusHistory`              Booking status transitions

  `Payments`                          Online and desk payment records

  `Refunds`                           Refund records and provider
                                      references

  `WebhookEvents`                     Stripe event IDs and processing
                                      state

  `Charges`                           Additional stay charges

  `Notifications`                     Email/in-app notification queue and
                                      delivery state

  `AuditLogs`                         Important actor/action/resource
                                      records
  -----------------------------------------------------------------------

The exact columns, foreign keys, indexes, nullability and enum values
must be defined in the Prisma schema and migrations.

### 7.2 Conceptual ER diagram

``` mermaid
erDiagram
    USERS ||--o{ BOOKINGS : creates
    USERS ||--o{ REFRESH_TOKENS : owns
    ROOM_TYPES ||--o{ ROOMS : contains
    ROOM_TYPES ||--o{ RATES : has
    ROOMS ||--o{ ROOM_PHOTOS : has
    ROOMS ||--o{ BOOKINGS : assigned_to
    BOOKINGS ||--o{ BOOKING_STATUS_HISTORY : records
    BOOKINGS ||--o{ PAYMENTS : receives
    BOOKINGS ||--o{ REFUNDS : has
    BOOKINGS ||--o{ CHARGES : includes
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : performs
    ROOM_TYPES }o--o{ AMENITIES : provides
```

This is a conceptual model. The final Prisma schema must also define the
exact join-table design for room-type amenities, payment/refund
relationships and webhook references.

### 7.3 Double-booking prevention

The database must prevent overlapping active reservations for the same
physical room.

A PostgreSQL exclusion constraint using GiST and `btree_gist` is the
preferred protection in the supplied architecture:

``` sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "Bookings"
ADD CONSTRAINT no_overlapping_active_room_bookings
EXCLUDE USING gist (
    "roomId" WITH =,
    daterange("checkIn", "checkOut", '[)') WITH &&
)
WHERE (
    "status" IN ('HELD', 'CONFIRMED', 'CHECKED_IN')
);
```

**Implementation notes**

-   Adapt quoted identifiers to the actual Prisma migration-generated
    table and column names.
-   Confirm the PostgreSQL version and extension permissions in the
    deployment environment.
-   The exclusion constraint is the final concurrency safeguard; a prior
    availability query alone is insufficient.
-   Catch exclusion violations and return HTTP `409 Conflict`.
-   Expire overdue holds before attempting a new hold, inside a
    transaction.
-   Apply the same protection when a receptionist changes a room at
    check-in.
-   The half-open date range `[)` permits a checkout date to be the next
    guest's check-in date.

### 7.4 Data integrity and money

-   Use PostgreSQL `NUMERIC(10,2)` or the corresponding Prisma Decimal
    type for monetary values.
-   Avoid floating-point arithmetic for money.
-   Store booking price snapshots so later rate changes do not alter
    existing bookings.
-   Use hotel-local `DATE` values for check-in and checkout dates.
-   Use transactions for reservation, payment-state, modification and
    checkout operations.
-   Define unique constraints for email addresses and Stripe event IDs
    where appropriate.
-   Add indexes for common searches, booking ownership, room/date lookup
    and worker queries.

------------------------------------------------------------------------

## 8. Booking and Payment State Management

### 8.1 Proposed booking lifecycle

The following state model uses the lifecycle states described by the
project workflows. The final transition rules and any additional
terminal states must be confirmed in implementation.

``` mermaid
stateDiagram-v2
    [*] --> HELD
    HELD --> CONFIRMED: Verified online payment or accepted desk payment
    HELD --> EXPIRED: Hold deadline reached
    HELD --> CANCELLED: Hold cancelled
    CONFIRMED --> CHECKED_IN: Receptionist checks in guest
    CONFIRMED --> CANCELLED: Cancellation accepted
    CONFIRMED --> NO_SHOW: No-show policy applied
    CHECKED_IN --> CHECKED_OUT: Checkout completed
    EXPIRED --> [*]
    CANCELLED --> [*]
    NO_SHOW --> [*]
    CHECKED_OUT --> [*]
```

### 8.2 State transition controls

-   State changes must be made by backend services.
-   Every meaningful transition must be written to
    `BookingStatusHistory`.
-   Invalid transitions must be rejected.
-   Hold expiry and no-show transitions must be safe to retry.
-   Payment events must not cause repeated state changes.
-   Room occupancy constraints must remain correct through each
    transition.

### 8.3 Payment state management

The payment implementation must distinguish at least:

-   Payment initiated.
-   Payment pending/processing.
-   Payment succeeded.
-   Payment failed or expired.
-   Refund pending.
-   Refund succeeded or failed.

Exact enum names and provider mapping should be defined in the payment
module. Payment state must not be inferred solely from the browser
redirect.

------------------------------------------------------------------------

## 9. API Plan

Base path: `/api/v1`.

All protected endpoints require authentication and applicable
authorization. Validate request bodies, query parameters and path
identifiers.

### 9.1 Authentication

  Method   Endpoint           Access           Purpose
  -------- ------------------ ---------------- ------------------------
  POST     `/auth/register`   Public           Register guest
  POST     `/auth/login`      Public           Authenticate
  POST     `/auth/refresh`    Refresh cookie   Rotate/refresh session

### 9.2 Availability and booking

  -------------------------------------------------------------------------------------
  Method            Endpoint                        Access            Purpose
  ----------------- ------------------------------- ----------------- -----------------
  GET               `/availability`                 Public            Search available
                                                                      rooms

  POST              `/bookings`                     Guest,            Create
                                                    Receptionist      booking/hold

  GET               `/bookings/{id}`                Guest owner,      View booking
                                                    Receptionist      

  PATCH             `/bookings/{id}`                Guest owner,      Modify booking
                                                    Receptionist      

  GET               `/bookings/{id}/refund-quote`   Guest owner,      Calculate refund
                                                    Receptionist      quote

  POST              `/bookings/{id}/cancel`         Guest owner,      Cancel booking
                                                    Receptionist      

  GET               `/bookings`                     Authorized staff  List permitted
                                                    / own guest       bookings
                                                    history           
  -------------------------------------------------------------------------------------

The list endpoint is included to support the supplied booking-history
and reservation-viewing stories; query filters and exact response fields
must be specified.

### 9.3 Payments

  -----------------------------------------------------------------------------------------
  Method            Endpoint                            Access            Purpose
  ----------------- ----------------------------------- ----------------- -----------------
  POST              `/bookings/{id}/checkout-session`   Guest owner       Create Stripe
                                                                          Checkout Session

  POST              `/webhooks/stripe`                  Stripe signature  Process Stripe
                                                                          webhook

  POST              `/bookings/{id}/payments`           Receptionist      Record desk
                                                                          payment
  -----------------------------------------------------------------------------------------

### 9.4 Stay operations

  Method   Endpoint                     Access         Purpose
  -------- ---------------------------- -------------- ------------------------
  POST     `/bookings/{id}/check-in`    Receptionist   Check in
  POST     `/bookings/{id}/charges`     Receptionist   Add extra charge
  POST     `/bookings/{id}/check-out`   Receptionist   Complete checkout
  PATCH    `/rooms/{id}/status`         Receptionist   Update cleaning status

### 9.5 Administration

  Endpoint                Access          Purpose
  ----------------------- --------------- --------------------------------
  `/admin/rooms`          Administrator   Manage rooms and room types
  `/admin/rates`          Administrator   Manage rates and pricing rules
  `/admin/staff`          Administrator   Manage staff accounts
  `GET /reports/{type}`   Administrator   View reports

The detailed API specification must define CRUD methods,
request/response schemas, pagination, filtering, error responses and
validation for each resource. Do not assume every admin endpoint is a
single method.

### 9.6 Standard API response and errors

Use a consistent response format. Example:

``` json
{
  "success": true,
  "data": {},
  "message": "Operation completed"
}
```

Expected error categories include:

  HTTP status   Use
  ------------- ----------------------------------------------
  400           Invalid request or business input
  401           Missing or invalid authentication
  403           Authenticated but not authorized
  404           Resource not found
  409           Booking conflict or invalid state conflict
  422           Validation/business rule failure, if adopted
  429           Rate limit exceeded
  500           Unexpected server error

Never expose stack traces, secrets, payment credentials or sensitive
internal details in production responses.

------------------------------------------------------------------------

## 10. Background Worker and Scheduled Jobs

The worker is a separate process from the API server, built from the
same backend project and using shared modules.

  -----------------------------------------------------------------------
  Job                     Schedule                Responsibility
  ----------------------- ----------------------- -----------------------
  Hold expiry             Every minute            Find expired holds,
                                                  request Stripe session
                                                  expiry where applicable
                                                  and release rooms

  Email outbox            Every minute            Send queued email and
                                                  retry failures

  Arrival reminders       Daily                   Notify guests arriving
                                                  soon

  No-show processing      Daily after configured  Mark eligible bookings
                          cutoff                  as no-show and apply
                                                  approved fee
  -----------------------------------------------------------------------

### 10.1 Worker design requirements

-   Jobs must be safe to retry.
-   A failed email must remain available for retry.
-   Worker errors must be logged and monitored.
-   Concurrent worker execution must not process the same item twice.
-   Use database transactions/locking or atomic claim updates for job
    ownership.
-   Define retry limits, backoff and dead-letter/manual-review behavior
    for permanently failing notifications.
-   Define worker health checks and alerts.

### 10.2 Transactional notification outbox

When a booking status changes and an email is required:

1.  Update the business record.
2.  Insert the notification/outbox record in the same database
    transaction.
3.  Commit the transaction.
4.  Worker claims queued notifications.
5.  Worker sends through the email provider.
6.  Worker marks successful delivery or records a retryable failure.

This avoids losing a notification when the provider is temporarily
unavailable.

------------------------------------------------------------------------

## 11. Security Plan

### 11.1 Authentication and sessions

-   Hash passwords with Argon2.
-   Issue short-lived access tokens.
-   Keep access tokens in frontend memory.
-   Store refresh tokens in secure, HTTP-only cookies.
-   Rotate refresh tokens.
-   Validate refresh-token state and revoke/expire tokens according to
    policy.
-   Protect refresh/logout flows against token replay and CSRF as
    applicable to the cookie configuration.

### 11.2 Authorization

-   Enforce role-based access control on the backend.
-   Enforce guest ownership for booking resources.
-   Restrict administrative endpoints to administrators.
-   Restrict stay-management endpoints to receptionists.
-   Validate authorization again inside sensitive service operations
    where necessary.

### 11.3 API and application security

-   Require HTTPS in deployed environments.
-   Validate all request data with Zod.
-   Apply rate limiting to login and room search.
-   Configure CORS to the approved frontend origin(s).
-   Use secure HTTP headers.
-   Keep secrets in environment variables or a suitable secret store.
-   Do not commit `.env` files, private keys or provider credentials.
-   Avoid logging passwords, tokens, card information or unnecessary
    personal data.
-   Use parameterized ORM operations and safe raw SQL.
-   Verify Stripe webhook signatures using the raw request body as
    required by Stripe.
-   Keep payment card data within Stripe.

### 11.4 Audit

Record important:

-   Booking creation, modification, cancellation and status changes.
-   Room/rate/policy changes.
-   Payments and refunds.
-   Staff account and role changes.
-   Sensitive administrative operations.

Audit records should not be silently overwritten as ordinary mutable
business data.

------------------------------------------------------------------------

## 12. Frontend Plan

### 12.1 Application areas

``` text
React Web Application
│
├── Public
│   ├── Home
│   ├── Room Search
│   ├── Room Details
│   ├── Login
│   └── Registration
│
├── Guest
│   ├── Guest Dashboard
│   ├── My Bookings
│   ├── Booking Details
│   ├── Modify Booking
│   ├── Cancellation / Refund Quote
│   └── Payment Redirect / Result
│
├── Receptionist
│   ├── Reception Dashboard
│   ├── Reservation Management
│   ├── Walk-in / Phone Booking
│   ├── Check-in
│   ├── Stay Charges
│   ├── Payment Recording
│   ├── Final Bill / Checkout
│   └── Room Cleaning Status
│
└── Administrator
    ├── Admin Dashboard
    ├── Room Types and Rooms
    ├── Amenities and Photos
    ├── Rates and Taxes
    ├── Refund Rules
    ├── Staff Management
    └── Reports
```

### 12.2 Frontend engineering rules

-   Keep API communication in a dedicated service/API layer.
-   Use protected route guards for navigation experience.
-   Treat backend authorization as authoritative.
-   Keep access tokens in memory.
-   Handle refresh and expired sessions consistently.
-   Validate forms for usability and rely on backend validation for
    security.
-   Display booking conflicts and payment states clearly.
-   Do not calculate authoritative prices or refunds only in the
    browser.
-   Do not treat a Stripe success redirect as final payment
    confirmation.

------------------------------------------------------------------------

## 13. Testing Strategy

### 13.1 Unit testing

Test isolated business logic:

-   Pricing calculations.
-   Tax calculations.
-   Refund calculations.
-   Booking state transitions.
-   Token validation and rotation.
-   Permission checks.
-   Checkout balance calculation.
-   No-show eligibility.

### 13.2 Integration testing

Test backend modules with PostgreSQL and external-service mocks/test
environments:

-   Prisma queries and migrations.
-   Booking transactions.
-   PostgreSQL overlap constraint.
-   Payment webhook verification.
-   Webhook idempotency.
-   Refund processing.
-   Email outbox creation and retry.
-   Worker job concurrency.
-   Role and ownership authorization.

### 13.3 End-to-end testing

Use Playwright to test:

-   Guest registration and login.
-   Room search.
-   Booking and payment journey.
-   Guest booking management.
-   Receptionist walk-in/phone booking.
-   Check-in and room reassignment.
-   Additional charges and payment.
-   Checkout.
-   Administrator room/rate/staff management.
-   Reports and dashboard access.

### 13.4 Critical acceptance tests

  -----------------------------------------------------------------------
  Test ID                 Scenario                Expected result
  ----------------------- ----------------------- -----------------------
  AT-001                  Two users attempt       Only one active booking
                          overlapping booking of  succeeds
                          the same room           
                          concurrently            

  AT-002                  Guest does not complete Hold expires and room
                          payment within 10       is released
                          minutes                 

  AT-003                  Stripe sends the same   Event is processed once
                          event more than once    

  AT-004                  Browser returns to      Booking is not
                          payment success URL     confirmed solely by
                          without verified        redirect
                          webhook                 

  AT-005                  Existing booking        Existing booking
                          followed by a rate      snapshot remains
                          update                  unchanged

  AT-006                  Guest accesses another  Request is rejected
                          guest's booking         

  AT-007                  Guest calls an          Request is rejected
                          administrator endpoint  

  AT-008                  Receptionist changes    Change is rejected
                          room during check-in to 
                          an occupied room        

  AT-009                  Checkout has an         Checkout is blocked
                          outstanding balance     

  AT-010                  Email provider is       Notification remains
                          temporarily unavailable queued and is retried

  AT-011                  Worker processes a job  Duplicate business
                          more than once          effect is prevented

  AT-012                  Refresh token is        Old token is rejected
                          rotated and old token   according to token
                          is reused               policy
  -----------------------------------------------------------------------

### 13.5 Testing tools

  Tool               Purpose
  ------------------ ---------------------------------
  Jest               Unit and backend tests
  Supertest          HTTP/API integration tests
  Playwright         Browser end-to-end tests
  Prisma             Schema and migration validation
  Stripe test mode   Payment and webhook testing

------------------------------------------------------------------------

## 14. Deployment and DevOps Plan

### 14.1 Docker Compose services

``` mermaid
flowchart TB
    INTERNET["Internet"] --> PROXY["Reverse Proxy — HTTPS"]
    subgraph CLOUD["Cloud Server / Docker Compose"]
        PROXY --> WEB["React Static Build"]
        PROXY --> API["Express API Container"]
        API --> DB[("PostgreSQL")]
        WORKER["Background Worker Container"] --> DB
        API --> MON["Metrics and Logs"]
        WORKER --> MON
        DB --> BACKUP["Daily Off-server Backup"]
    end
    API <--> STRIPE["Stripe"]
    API <--> MAIL["Email Provider"]
    API <--> FILES["Room Photo Storage"]
```

### 14.2 Network exposure

-   The reverse proxy is the public entry point.
-   React static assets are served through the proxy.
-   API traffic is routed through the proxy.
-   PostgreSQL is not publicly exposed.
-   Worker is not publicly exposed.
-   Internal services communicate over a private Docker network.
-   Provider credentials are injected securely at runtime.

### 14.3 CI/CD pipeline

``` mermaid
flowchart LR
    PUSH["Code Push / Pull Request"] --> CI["GitHub Actions"]
    CI --> LINT["Static Checks"]
    LINT --> UNIT["Jest"]
    UNIT --> API["Supertest"]
    API --> E2E["Playwright"]
    E2E --> BUILD["Build Images"]
    BUILD --> MIGRATE["Apply Reviewed Migrations"]
    MIGRATE --> DEPLOY["Deploy"]
    DEPLOY --> HEALTH["Health Checks"]
    HEALTH --> LIVE["Running Application"]
```

The exact order of browser tests and deployment tests may vary by
pipeline design. Production deployment must be gated by required checks.

### 14.4 Monitoring

-   Prometheus: metrics.
-   Grafana: dashboards and alert visualization.
-   Loki: application logs.
-   Monitor API availability, latency and errors.
-   Monitor payment failures and webhook errors.
-   Monitor worker heartbeat and job failures.
-   Monitor database health, storage and backup outcomes.

### 14.5 Backup and recovery

-   Create daily PostgreSQL backups.
-   Store backups off-server.
-   Protect backup access and credentials.
-   Define retention policy.
-   Perform periodic restore tests.
-   Document recovery steps and recovery objectives before production
    launch.

A single-server deployment has a single point of failure. This is an
acknowledged baseline limitation and must be documented.

------------------------------------------------------------------------

## 15. Non-Functional Requirements

  -----------------------------------------------------------------------
  Category                            Requirement
  ----------------------------------- -----------------------------------
  Reliability                         Prevent double bookings and
                                      duplicate payment effects

  Security                            Enforce authentication, role checks
                                      and resource ownership

  Data integrity                      Use transactions, constraints and
                                      immutable booking price snapshots

  Performance                         Keep room search and staff
                                      operations responsive under
                                      expected hotel load

  Maintainability                     Keep backend modules logically
                                      separated

  Scalability                         Allow later scaling of API and
                                      worker processes without changing
                                      the modular baseline

  Usability                           Provide clear guest booking and
                                      staff operational workflows

  Availability                        Version 1 requires internet access;
                                      offline mode is excluded

  Observability                       Collect logs, metrics and worker
                                      health

  Recoverability                      Maintain off-server backups and
                                      verify restore procedures
  -----------------------------------------------------------------------

Specific numerical service-level targets (response times, uptime,
concurrent users, recovery point and recovery time) are **TBD** and
should be agreed before performance testing and production acceptance.

------------------------------------------------------------------------

## 16. Implementation Roadmap

The following sequence is a proposed delivery plan. Exact sprint
duration, staffing and calendar dates are to be agreed by the project
team.

### Phase 1 --- Requirements and foundation

-   Confirm the 56 user stories and acceptance criteria.
-   Confirm role permissions.
-   Confirm cancellation, refund and no-show policies.
-   Confirm individual-room allocation behavior.
-   Set up repository and project conventions.
-   Set up React, Express, Prisma and PostgreSQL.
-   Configure environment handling and Docker development services.
-   Establish CI checks.

**Exit criteria:** Application skeleton runs, database connects and
initial CI checks pass.

### Phase 2 --- Database and authentication

-   Design Prisma schema.
-   Create migrations and seed data.
-   Implement user registration and login.
-   Implement Argon2 password hashing.
-   Implement access and refresh tokens.
-   Implement refresh-token rotation.
-   Implement authentication and RBAC middleware.
-   Add authentication tests.

**Exit criteria:** Users can authenticate and protected endpoints
enforce roles and ownership.

### Phase 3 --- Room catalogue and pricing

-   Implement room types and rooms.
-   Implement amenities and room photos.
-   Configure storage integration.
-   Implement base, weekend and seasonal rates.
-   Implement tax and refund rule configuration.
-   Implement price calculation and snapshot logic.
-   Implement administrator screens.

**Exit criteria:** Administrators can manage room data and rates; room
information and prices can be retrieved.

### Phase 4 --- Availability and booking

-   Implement availability search.
-   Implement overlap detection.
-   Add PostgreSQL exclusion constraint.
-   Implement temporary holds.
-   Implement booking creation and status history.
-   Implement booking detail/history access.
-   Implement modification and cancellation workflows.
-   Add concurrent booking tests.

**Exit criteria:** Booking operations are transactional and overlapping
active reservations cannot be committed.

### Phase 5 --- Payments

-   Configure Stripe test environment.
-   Implement Checkout Session creation.
-   Implement signed webhook verification.
-   Implement webhook event idempotency.
-   Implement payment status management.
-   Implement desk payment records.
-   Implement refunds and late-payment handling.
-   Add payment integration tests.

**Exit criteria:** Online payment is confirmed only through verified
backend processing, and repeated webhook delivery has no duplicate
effect.

### Phase 6 --- Receptionist stay operations

-   Implement reservation management screens.
-   Implement walk-in and telephone booking.
-   Implement check-in and room reassignment.
-   Implement extra charges.
-   Implement final bill calculation.
-   Implement payment recording.
-   Implement checkout balance enforcement.
-   Implement room cleaning status updates.

**Exit criteria:** Receptionist can complete the operational reservation
and stay lifecycle.

### Phase 7 --- Notifications and background worker

-   Implement notification/outbox persistence.
-   Implement email provider integration.
-   Implement email worker and retry behavior.
-   Implement hold expiry.
-   Implement arrival reminders.
-   Implement no-show processing.
-   Add worker concurrency and retry tests.

**Exit criteria:** Scheduled tasks operate reliably and can be
monitored.

### Phase 8 --- Reports, audit and hardening

-   Implement audit logging across critical operations.
-   Implement administrator reports.
-   Implement dashboard.
-   Complete security review.
-   Complete API integration and end-to-end tests.
-   Review logging and sensitive-data handling.
-   Perform expected-load and concurrency testing.

**Exit criteria:** Required role workflows pass and critical system
controls are verified.

### Phase 9 --- Deployment and release

-   Finalize Docker Compose configuration.
-   Configure reverse proxy and HTTPS.
-   Configure production environment secrets.
-   Configure GitHub Actions deployment.
-   Apply production database migrations.
-   Configure Prometheus, Grafana and Loki.
-   Configure off-server backups.
-   Perform restore and release verification.

**Exit criteria:** Production deployment passes smoke tests, monitoring
is active and backup recovery is demonstrated.

------------------------------------------------------------------------

## 17. Requirements Traceability

This section maps user-story groups to implementation areas and
verification.

  -----------------------------------------------------------------------
  User story IDs          Primary module(s)       Main verification
  ----------------------- ----------------------- -----------------------
  US-001--002             Authentication, Users   Registration/login
                                                  tests

  US-003--005             Rooms, Availability,    Search/detail/price
                          Pricing                 tests

  US-006--007             Bookings, Availability  Hold and concurrency
                                                  tests

  US-008                  Payments, Bookings      Stripe
                                                  integration/webhook
                                                  tests

  US-009--014             Bookings, Payments,     Ownership, history,
                          Notifications           modify, cancel and
                                                  email tests

  US-015--021             Authentication,         Receptionist access and
                          Bookings                reservation tests

  US-022                  Payments                Desk payment tests

  US-023--024             Stays, Rooms, Bookings  Check-in and
                                                  reassignment tests

  US-025--028             Stays, Payments         Charges, bill, payment
                                                  and checkout tests

  US-029                  Rooms                   Cleaning-status tests

  US-030                  Authentication          Administrator access
                                                  test

  US-031--035             Rooms                   Room catalogue, amenity
                                                  and photo tests

  US-036--040             Pricing                 Rate, tax and
                                                  refund-policy tests

  US-041                  Users, Authentication   Staff account and role
                                                  tests

  US-042--043             Reports                 Report/dashboard tests

  US-044                  Bookings, PostgreSQL    Concurrent overlap test

  US-045                  Worker, Bookings,       Hold-expiry test
                          Payments                

  US-046--047             Payments                Signature and
                                                  idempotency tests

  US-048--049             Pricing, Bookings       Snapshot and
                                                  calculation tests

  US-050--051             Stays, Payments         Balance and checkout
                                                  tests

  US-052--053             Notifications, Worker   Outbox and reminder
                                                  tests

  US-054                  Worker, Bookings        No-show tests

  US-055                  Shared Audit Logging    Audit coverage tests

  US-056                  Authentication          Refresh rotation/reuse
                                                  tests
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 18. Open Decisions and Risks

The following items must be resolved. They are not silently assumed by
this plan.

  ---------------------------------------------------------------------------
  ID                      Decision / risk         Required resolution
  ----------------------- ----------------------- ---------------------------
  OD-01                   Cancellation policy     Confirm the 48-hour free
                                                  cancellation rule and
                                                  penalty after that period

  OD-02                   No-show policy          Confirm cutoff time, fee
                                                  and local-time handling

  OD-03                   Shortened stay          Confirm whether a penalty
                                                  applies when a guest
                                                  shortens a reservation

  OD-04                   Room allocation         Confirm whether a physical
                                                  room is assigned at hold
                                                  time or only a room type is
                                                  reserved

  OD-05                   Stripe timing           Confirm how the 10-minute
                                                  application hold interacts
                                                  with Stripe Checkout
                                                  session expiry

  OD-06                   Email provider          Select provider and
                                                  credentials/configuration

  OD-07                   Photo storage           Select file/object storage
                                                  provider and upload/access
                                                  strategy

  OD-08                   Payment policy          Confirm accepted desk
                                                  payment methods and refund
                                                  handling

  OD-09                   Reports                 Define exact report types,
                                                  fields, filters and date
                                                  ranges

  OD-10                   Operational targets     Define performance,
                                                  availability, RPO and RTO
                                                  targets

  OD-11                   Staff account lifecycle Define password setup,
                                                  reset, deactivation and
                                                  role-change procedures

  OD-12                   Worker coordination     Define job claiming, retry
                                                  limits and concurrent
                                                  worker safeguards
  ---------------------------------------------------------------------------

### Main project risks

-   A race condition in booking creation could cause double bookings if
    database constraints are omitted.
-   Incorrect webhook handling could confirm an unpaid booking or
    process an event twice.
-   Incorrect refund rules could result in financial loss or customer
    disputes.
-   A stopped worker could delay hold release, email delivery and
    no-show processing.
-   Email-provider outages could delay notifications.
-   Single-server failure could make the application unavailable.
-   Incorrect permissions could expose guest information or
    administrative functions.
-   Unverified backup restoration could make recovery impossible after
    data loss.

------------------------------------------------------------------------

## 19. Definition of Done

A feature is complete only when:

1.  Its approved user story and acceptance criteria are satisfied.
2.  Backend validation and authorization are implemented.
3.  Business logic is in the correct service/module.
4.  Database schema and migrations are updated where required.
5.  Unit and integration tests pass.
6.  Relevant end-to-end tests pass.
7.  Error handling and user feedback are implemented.
8.  Sensitive information is not exposed in logs or responses.
9.  API documentation is updated.
10. Audit and notification behavior is implemented where required.
11. Monitoring/logging is sufficient for operational support.
12. Code review and CI checks pass.

------------------------------------------------------------------------

## 20. Release Acceptance Checklist

### Guest

-   [ ] Guest can register and log in.
-   [ ] Guest can search available rooms.
-   [ ] Guest can view room details and prices.
-   [ ] Guest can create a temporary hold.
-   [ ] Guest can complete Stripe payment.
-   [ ] Guest can view their own booking details and history.
-   [ ] Guest can modify and cancel an eligible booking.
-   [ ] Guest can view a refund quote.
-   [ ] Guest receives booking notifications.

### Receptionist

-   [ ] Receptionist can log in and view reservations.
-   [ ] Receptionist can create walk-in and telephone bookings.
-   [ ] Receptionist can modify and cancel bookings.
-   [ ] Receptionist can view refund quotes.
-   [ ] Receptionist can record desk payments.
-   [ ] Receptionist can check in guests and change room assignment
    safely.
-   [ ] Receptionist can add extra charges.
-   [ ] Receptionist can view final bills and record payments.
-   [ ] Receptionist can complete checkout only when the balance is
    settled.
-   [ ] Receptionist can update room cleaning status.

### Administrator

-   [ ] Administrator can manage room types and rooms.
-   [ ] Administrator can manage amenities and photos.
-   [ ] Administrator can manage rates, taxes and refund rules.
-   [ ] Administrator can manage staff accounts.
-   [ ] Administrator can view reports and dashboard information.

### System

-   [ ] Concurrent overlapping bookings are prevented.
-   [ ] Holds expire after the configured 10-minute application period.
-   [ ] Stripe webhook signatures are verified.
-   [ ] Duplicate webhook events do not create duplicate effects.
-   [ ] Booking price snapshots are preserved.
-   [ ] Pricing, taxes and refunds are calculated on the server.
-   [ ] Checkout is blocked for outstanding balances.
-   [ ] Emails are queued and retried.
-   [ ] Arrival reminders run.
-   [ ] No-show processing follows the approved policy.
-   [ ] Audit logs record critical operations.
-   [ ] Refresh tokens are validated and rotated.
-   [ ] Monitoring, backups and restore procedures are verified.

------------------------------------------------------------------------

## 21. Final Architecture Principles

1.  Keep the baseline as a three-tier modular monolith.
2.  Keep React separate from database access; all data operations go
    through the Express API.
3.  Keep business rules in backend services.
4.  Use PostgreSQL constraints and transactions as the final protection
    for booking integrity.
5.  Treat Stripe webhooks, not browser redirects, as authoritative
    payment evidence.
6.  Make payment and background-job processing idempotent.
7.  Preserve booking price snapshots.
8.  Enforce role permissions and guest ownership on the server.
9.  Use the background worker for time-dependent operations.
10. Keep Redis, RabbitMQ and microservices out of the baseline until
    formally approved.

**End of project plan.**
