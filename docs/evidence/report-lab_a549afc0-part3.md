# Small Office Network Design

- Lab: `lab_a549afc0`
- Mode: Deploy
- Result: **Partially met**
- Requirements: 9 of 15 met, 5 not met, 1 not verified
- Generated: 2026-12-08 16:22 UTC
- Project file: `data/labs/lab_a549afc0/artifacts/lab_a549afc0.pkt` (67.4 KB)

## Request

**Prompt: Small Office Network Design**

Design a small office network using Cisco Packet Tracer.

The network should contain:
- 1 Router
- 2 Switches
- 1 Server
- 4 Desktop Computers
- 1 Network Printer
- 2 Laptops connected through Wi-Fi
- 1 Wireless Access Point

**Network Structure:**
- Administration Department: 2 PCs
- IT Department: 2 PCs
- Shared Resources: 1 Server and 1 Network Printer
- Wireless Network: 2 Laptops

**Requirements:**
1. Connect all network devices properly.
2. Assign unique IP addresses to each device.
3. Configure the server to provide basic network services.
4. Configure wireless connectivity for laptops.
5. Enable communication between departments.
6. Test the network using ping commands.

Make the topology professional, organized, realistic, and easy to understand, with clear device names, IP addresses, and network connections.

## Executive summary

Small Office Network Design — Partially met. 9 of 15 requirements met, 5 not met. Plan validation: passed. Deployment: 11/11 devices and 10/10 links verified. Ping: 4 of 4 replies. Configurations: 3 running configurations read back.

## Requirement coverage

| Requirement | Result | Evidence |
|---|---|---|
| 1 router | Met | 1 of 1 router in the saved plan (R1). |
| 2 switchs | Met | 2 of 2 switches in the saved plan (SW1, SW2). |
| 1 server | Met | 1 of 1 server in the saved plan (SRV1). |
| 4 desktop computers | Met | 4 of 4 desktop computers in the saved plan (PC1, PC2, PC3, PC4). |
| 2 laptops | Met | 2 of 2 laptops in the saved plan (LT1, LT2). |
| 1 wireless access point | Met | 1 of 1 wireless access point in the saved plan (AP1). |
| 1 network printer | Not met | 0 of 1 network printer in the saved plan. pt_add_device is not allowed in opencode.json; the planner has no printer argument either, so a printer cannot be requested or created. |
| 2 laptops connected over Wi-Fi | Not met | 0 of 2 laptops have wireless enabled in the plan. 1 access point recorded. pt_add_module (wireless NIC) and pt_wireless_ap are not allowed in opencode.json; lab_a549afc0 (recorded run) cabled both laptops and AP1 had no clients. |
| Departments separated (Administration / IT) | Not met | All end hosts share one subnet (192.168.0.0/24); the plan has no VLANs. |
| Connect all network devices properly. | Met | Every planned device appears in at least one saved link (10 links). |
| Assign unique IP addresses to each device. | Met | No duplicate IPv4 addresses in the saved plan. |
| Configure the server to provide basic network services. | Not verified | No server service (DHCP/DNS/HTTP) was configured or read back in this lab. |
| Configure wireless connectivity for laptops. | Not met | 0 of 2 laptops have wireless enabled in the plan. 1 access point recorded. pt_add_module (wireless NIC) and pt_wireless_ap are not allowed in opencode.json; lab_a549afc0 (recorded run) cabled both laptops and AP1 had no clients. |
| Enable communication between departments. | Not met | All end hosts share one subnet (192.168.0.0/24); the plan has no VLANs. |
| Test the network using ping commands. | Met | PC1 → 192.168.0.4: CONNECTIVITY OK |

## Deviations from the request

- **Network printer not as requested** — 0 of 1 network printer in the saved plan. pt_add_device is not allowed in opencode.json; the planner has no printer argument either, so a printer cannot be requested or created.
- **Laptops are not wireless** — 0 of 2 laptops have wireless enabled in the plan. 1 access point recorded. pt_add_module (wireless NIC) and pt_wireless_ap are not allowed in opencode.json; lab_a549afc0 (recorded run) cabled both laptops and AP1 had no clients.
- **Departments share one network** — All end hosts share one subnet (192.168.0.0/24); the plan has no VLANs.
- **Live DHCP leases differ from the plan's addresses** — PC1 uses 192.168.0.7, the plan said 192.168.0.2; PC2 uses 192.168.0.4, the plan said 192.168.0.3; PC3 uses 192.168.0.6, the plan said 192.168.0.4; PC4 uses 192.168.0.3, the plan said 192.168.0.5; LT1 uses 192.168.0.5, the plan said 192.168.0.6; LT2 uses 192.168.0.2, the plan said 192.168.0.7. Use the live leases when testing.
- **Requested ping not run: PC1 → PC4** — Recorded ping went to 192.168.0.4, not PC4.

## Topology

11 devices, 10 links, 0 VLANs.

| Device | Model | Role | VLAN | Interfaces |
|---|---|---|---|---|
| R1 | 2911 | core_router | — | Gi0/0 192.168.0.1/24; Gi0/1 192.168.1.1/24 |
| SW1 | 2960-24TT | access_switch | — | — |
| PC1 | PC-PT | end_host | — | Fa0 192.168.0.2/24 |
| PC2 | PC-PT | end_host | — | Fa0 192.168.0.3/24 |
| PC3 | PC-PT | end_host | — | Fa0 192.168.0.4/24 |
| PC4 | PC-PT | end_host | — | Fa0 192.168.0.5/24 |
| LT1 | Laptop-PT | end_host | — | Fa0 192.168.0.6/24 |
| LT2 | Laptop-PT | end_host | — | Fa0 192.168.0.7/24 |
| SW2 | 2960-24TT | access_switch | — | — |
| AP1 | AccessPoint-PT | end_host | — | — |
| SRV1 | Server-PT | server_host | — | Fa0 192.168.0.8/24 |

## Addressing

| Device | Interface | Address | Gateway | VLAN |
|---|---|---|---|---|
| R1 | Gi0/0 | 192.168.0.1/24 | — | — |
| R1 | Gi0/1 | 192.168.1.1/24 | — | — |
| SW1 | — | — | — | — |
| PC1 | Fa0 | 192.168.0.2/24 | 192.168.0.1 | — |
| PC2 | Fa0 | 192.168.0.3/24 | 192.168.0.1 | — |
| PC3 | Fa0 | 192.168.0.4/24 | 192.168.0.1 | — |
| PC4 | Fa0 | 192.168.0.5/24 | 192.168.0.1 | — |
| LT1 | Fa0 | 192.168.0.6/24 | 192.168.0.1 | — |
| LT2 | Fa0 | 192.168.0.7/24 | 192.168.0.1 | — |
| SW2 | — | — | — | — |
| AP1 | — | — | — | — |
| SRV1 | Fa0 | 192.168.0.8/24 | 192.168.0.1 | — |

## Links

| A | Port | B | Port | Cable |
|---|---|---|---|---|
| R1 | Gi0/0 | SW1 | Gi0/1 | straight |
| R1 | Gi0/1 | SW2 | Gi0/1 | straight |
| SW1 | Fa0/1 | PC1 | Fa0 | straight |
| SW1 | Fa0/2 | PC2 | Fa0 | straight |
| SW1 | Fa0/3 | PC3 | Fa0 | straight |
| SW1 | Fa0/4 | PC4 | Fa0 | straight |
| SW1 | Fa0/5 | LT1 | Fa0 | straight |
| SW1 | Fa0/6 | LT2 | Fa0 | straight |
| SW1 | Fa0/7 | AP1 | Port 0 | straight |
| SW1 | Fa0/8 | SRV1 | Fa0 | straight |

## Step-by-step configuration

### 1. Review the topology

Review the device inventory, IP addressing table, and physical links above.

![Packet Tracer topology](./artifacts/lab_a549afc0-topology.png)

### 2. R1 configuration

Captured from the device's running configuration after deployment.

```text
Building configuration...

Current configuration : 1036 bytes
!
version 15.1
no service timestamps log datetime msec
no service timestamps debug datetime msec
no service password-encryption
!
hostname R1
!
!
!
!
ip dhcp excluded-address 192.168.0.1
ip dhcp excluded-address 192.168.0.8
ip dhcp excluded-address 192.168.1.1
!
ip dhcp pool LAN_R1_0
 network 192.168.0.0 255.255.255.0
 default-router 192.168.0.1
 dns-server 8.8.8.8
ip dhcp pool LAN_R1_1
 network 192.168.1.0 255.255.255.0
 default-router 192.168.1.1
 dns-server 8.8.8.8
!
!
!
ip cef
no ipv6 cef
!
!
!
!
license udi pid CISCO2911/K9 sn FTX15246CL7-
!
!
!
!
!
!
!
!
!
!
!
no ip domain-lookup
!
!
spanning-tree mode pvst
!
!
!
!
!
!
interface GigabitEthernet0/0
 ip address 192.168.0.1 255.255.255.0
 duplex auto
 speed auto
!
interface GigabitEthernet0/1
 ip address 192.168.1.1 255.255.255.0
 duplex auto
 speed auto
!
interface GigabitEthernet0/2
 no ip address
 duplex auto
 speed auto
!
interface Vlan1
 no ip address
!
ip classless
!
ip flow-export version 9
!
!
!
!
!
!
!
line con 0
!
line aux 0
!
line vty 0 4
 login
!
!
!
end

Final prompt: R1#  (mode: enable)

GUI: could not show it (The dialog for 'R1' did not open. Is it inside a cluster or covered by another device? Try opening it once by hand.). The work was still done through the API.
```

_No console screenshot was captured for this device._

### 3. SW1 configuration

Captured from the device's running configuration after deployment.

```text
Building configuration...

Current configuration : 1077 bytes
!
version 12.2
no service timestamps log datetime msec
no service timestamps debug datetime msec
no service password-encryption
!
hostname SW1
!
!
!
!
!
!
spanning-tree mode pvst
spanning-tree extend system-id
!
interface FastEthernet0/1
!
interface FastEthernet0/2
!
interface FastEthernet0/3
!
interface FastEthernet0/4
!
interface FastEthernet0/5
!
interface FastEthernet0/6
!
interface FastEthernet0/7
!
interface FastEthernet0/8
!
interface FastEthernet0/9
!
interface FastEthernet0/10
!
interface FastEthernet0/11
!
interface FastEthernet0/12
!
interface FastEthernet0/13
!
interface FastEthernet0/14
!
interface FastEthernet0/15
!
interface FastEthernet0/16
!
interface FastEthernet0/17
!
interface FastEthernet0/18
!
interface FastEthernet0/19
!
interface FastEthernet0/20
!
interface FastEthernet0/21
!
interface FastEthernet0/22
!
interface FastEthernet0/23
!
interface FastEthernet0/24
!
interface GigabitEthernet0/1
!
interface GigabitEthernet0/2
!
interface Vlan1
 no ip address
 shutdown
!
!
!
!
line con 0
!
line vty 0 4
 login
line vty 5 15
 login
!
!
!
!
end

Final prompt: SW1#  (mode: enable)

GUI: could not show it (The dialog for 'SW1' did not open. Is it inside a cluster or covered by another device? Try opening it once by hand.). The work was still done through the API.
```

_No console screenshot was captured for this device._

### 4. SW2 configuration

Captured from the device's running configuration after deployment.

```text
Building configuration...

Current configuration : 1077 bytes
!
version 12.2
no service timestamps log datetime msec
no service timestamps debug datetime msec
no service password-encryption
!
hostname SW2
!
!
!
!
!
!
spanning-tree mode pvst
spanning-tree extend system-id
!
interface FastEthernet0/1
!
interface FastEthernet0/2
!
interface FastEthernet0/3
!
interface FastEthernet0/4
!
interface FastEthernet0/5
!
interface FastEthernet0/6
!
interface FastEthernet0/7
!
interface FastEthernet0/8
!
interface FastEthernet0/9
!
interface FastEthernet0/10
!
interface FastEthernet0/11
!
interface FastEthernet0/12
!
interface FastEthernet0/13
!
interface FastEthernet0/14
!
interface FastEthernet0/15
!
interface FastEthernet0/16
!
interface FastEthernet0/17
!
interface FastEthernet0/18
!
interface FastEthernet0/19
!
interface FastEthernet0/20
!
interface FastEthernet0/21
!
interface FastEthernet0/22
!
interface FastEthernet0/23
!
interface FastEthernet0/24
!
interface GigabitEthernet0/1
!
interface GigabitEthernet0/2
!
interface Vlan1
 no ip address
 shutdown
!
!
!
!
line con 0
!
line vty 0 4
 login
line vty 5 15
 login
!
!
!
!
end

Final prompt: SW2#  (mode: enable)

GUI: could not show it (The dialog for 'SW2' did not open. Is it inside a cluster or covered by another device? Try opening it once by hand.). The work was still done through the API.
```

_No console screenshot was captured for this device._

### 5. Verify connectivity

Result: **Passed**.

| From | To | Expected | Result | Evidence |
|---|---|---|---|---|
| PC1 | PC4 | Reply | Not run | Recorded ping went to 192.168.0.4, not PC4. |
| PC1 | 192.168.0.4 | Reply | Passed | 4 of 4 replies, 0% loss |

_The ping passed, but no command-prompt screenshot was captured._

Recorded result: PC1 → 192.168.0.4: CONNECTIVITY OK · Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),

## Notes

- Export: lab_a549afc0.pkt

## Supporting files

- `data/labs/lab_a549afc0/artifacts/lab_a549afc0.pkt` — Packet Tracer project (67.4 KB). One canonical copy is kept with the lab.

---

Generated by PacketPilot from saved lab data. Requirement coverage, deviations, device configs and screenshots are included only when the saved plan, checks or tool results support them.
